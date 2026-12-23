-- Asset loan transactions.
--
-- Creating, updating, returning and cancelling a loan used several separate
-- requests, so a failure part-way could leave an asset marked as loaned without
-- a loan, or a loan half returned. The backend now calls the two functions below.
--
-- Apply this BEFORE deploying the backend version that uses it.
-- Safe to re-run.

BEGIN;

-- =========================================
-- Asset loan transactions
-- =========================================
-- A loan change touches asset_loan, asset_loan_item and asset together. Each
-- function runs in one transaction, so a failure part-way leaves nothing behind.
-- The backend decides what to change; these functions apply it.
--
-- SQLSTATE PT409 makes PostgREST answer with HTTP 409 (a version or state conflict).
-- p_location_ids: NULL means no location filter; an empty array matches nothing.

-- Creates a loan with one Loaned item per asset, and marks each asset as loaned.
-- p_assets: [{ "asset_id": 1, "version": 3 }, ...]
CREATE OR REPLACE FUNCTION public.create_asset_loan(
  p_loan         jsonb,
  p_assets       jsonb,
  p_actor_id     bigint,
  p_location_ids bigint[]
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_loan    public.asset_loan;
  v_items   jsonb;
  v_updated integer;
BEGIN
  INSERT INTO public.asset_loan (
    location_id, borrower_profile_id, lender_user_id, start_loan_date,
    end_loan_date, remark, status, created_by, updated_by
  )
  VALUES (
    (p_loan->>'location_id')::bigint,
    (p_loan->>'borrower_profile_id')::bigint,
    (p_loan->>'lender_user_id')::bigint,
    (p_loan->>'start_loan_date')::date,
    (p_loan->>'end_loan_date')::date,
    p_loan->>'remark',
    (p_loan->>'status')::public.asset_loan_status,
    p_actor_id,
    p_actor_id
  )
  RETURNING * INTO v_loan;

  -- Lock in id order, so two loans that share assets cannot deadlock.
  PERFORM 1
  FROM public.asset a
  WHERE a.asset_id IN (SELECT (e->>'asset_id')::bigint FROM jsonb_array_elements(p_assets) e)
  ORDER BY a.asset_id
  FOR UPDATE;

  UPDATE public.asset a
  SET status = 'Loaned',
      loanable = FALSE,
      loan_to_profile_id = v_loan.borrower_profile_id,
      updated_by = p_actor_id,
      version = a.version + 1
  FROM jsonb_array_elements(p_assets) e
  WHERE a.asset_id = (e->>'asset_id')::bigint
    AND a.version = (e->>'version')::integer
    AND a.status = 'In Storage'
    AND a.loanable
    AND a.location_id = v_loan.location_id
    AND (p_location_ids IS NULL OR a.location_id = ANY(p_location_ids));
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 0 OR v_updated <> jsonb_array_length(p_assets) THEN
    RAISE EXCEPTION 'Asset was modified by another user. Please refresh and try again.'
      USING ERRCODE = 'PT409';
  END IF;

  WITH inserted AS (
    INSERT INTO public.asset_loan_item (
      asset_loan_id, location_id, asset_id, item_status, created_by, updated_by
    )
    SELECT v_loan.asset_loan_id, v_loan.location_id, (e.value->>'asset_id')::bigint,
           'Loaned', p_actor_id, p_actor_id
    FROM jsonb_array_elements(p_assets) WITH ORDINALITY AS e(value, position)
    ORDER BY e.position
    RETURNING *
  )
  SELECT jsonb_agg(to_jsonb(inserted) ORDER BY inserted.loan_item_id) INTO v_items FROM inserted;

  RETURN jsonb_build_object('loan', to_jsonb(v_loan), 'items', v_items);
END;
$$;

-- Changes an open loan and any of its items, with the matching asset state.
--
-- p_expected_version: the loan version the caller read, or NULL to skip the check.
-- p_loan_updates:     any of remark, end_loan_date, status, return_date. A changed
--                     end_loan_date also adds an extension history row.
-- p_items:            [{ "loan_item_id", "version", "item_status",
--                        "asset_status", "asset_loanable" }, ...]
-- p_return_date:      the return date of the items, and of a loan that closes.
--
-- When no item is left on loan, the loan closes: Cancelled if every item was
-- cancelled, otherwise Returned. The loan row is locked first, so two people
-- returning different items at the same time cannot leave the loan open.
CREATE OR REPLACE FUNCTION public.apply_asset_loan_changes(
  p_asset_loan_id    bigint,
  p_expected_version integer,
  p_loan_updates     jsonb,
  p_items            jsonb,
  p_return_date      date,
  p_actor_id         bigint,
  p_location_ids     bigint[]
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_loan          public.asset_loan;
  v_updates       jsonb := COALESCE(p_loan_updates, '{}'::jsonb);
  v_item_count    integer := jsonb_array_length(COALESCE(p_items, '[]'::jsonb));
  v_updated       integer;
  v_all_cancelled boolean;
  v_items         jsonb;
BEGIN
  SELECT * INTO v_loan
  FROM public.asset_loan l
  WHERE l.asset_loan_id = p_asset_loan_id
    AND (p_location_ids IS NULL OR l.location_id = ANY(p_location_ids))
  FOR UPDATE;

  IF NOT FOUND
     OR (p_expected_version IS NOT NULL AND v_loan.version <> p_expected_version)
     OR v_loan.status NOT IN ('Active', 'Overdue') THEN
    RAISE EXCEPTION 'Asset loan was modified by another user. Please refresh and try again.'
      USING ERRCODE = 'PT409';
  END IF;

  IF v_item_count > 0 THEN
    UPDATE public.asset_loan_item i
    SET item_status = (e->>'item_status')::public.asset_loan_item_status,
        return_date = p_return_date,
        updated_by = p_actor_id,
        version = i.version + 1
    FROM jsonb_array_elements(p_items) e
    WHERE i.loan_item_id = (e->>'loan_item_id')::bigint
      AND i.asset_loan_id = p_asset_loan_id
      AND i.version = (e->>'version')::integer
      AND i.item_status = 'Loaned';
    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated <> v_item_count THEN
      RAISE EXCEPTION 'Asset loan item was modified by another user. Please refresh and try again.'
        USING ERRCODE = 'PT409';
    END IF;

    UPDATE public.asset a
    SET status = (e->>'asset_status')::public.asset_status,
        loanable = (e->>'asset_loanable')::boolean,
        loan_to_profile_id = NULL,
        updated_by = p_actor_id,
        version = a.version + 1
    FROM jsonb_array_elements(p_items) e
    JOIN public.asset_loan_item i ON i.loan_item_id = (e->>'loan_item_id')::bigint
    WHERE a.asset_id = i.asset_id
      AND (p_location_ids IS NULL OR a.location_id = ANY(p_location_ids));
    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated <> v_item_count THEN
      RAISE EXCEPTION 'An asset on this loan is not available at your locations.'
        USING ERRCODE = 'PT409';
    END IF;

    SELECT bool_and(i.item_status = 'Cancelled') INTO v_all_cancelled
    FROM public.asset_loan_item i
    WHERE i.asset_loan_id = p_asset_loan_id
    HAVING bool_and(i.item_status <> 'Loaned');

    IF FOUND THEN
      v_updates := v_updates || jsonb_build_object(
        'status', CASE WHEN v_all_cancelled THEN 'Cancelled' ELSE 'Returned' END,
        'return_date', p_return_date
      );
    END IF;
  END IF;

  IF v_updates ? 'end_loan_date'
     AND (v_updates->>'end_loan_date')::date <> v_loan.end_loan_date THEN
    INSERT INTO public.asset_loan_extension_history (
      asset_loan_id, previous_end_loan_date, new_end_loan_date, created_by, updated_by
    )
    VALUES (
      p_asset_loan_id, v_loan.end_loan_date, (v_updates->>'end_loan_date')::date,
      p_actor_id, p_actor_id
    );
  END IF;

  -- Resolving one of several items leaves the loan row, and its version, unchanged.
  IF v_item_count = 0 OR v_updates <> '{}'::jsonb THEN
    UPDATE public.asset_loan l
    SET remark = CASE WHEN v_updates ? 'remark'
                      THEN v_updates->>'remark' ELSE l.remark END,
        end_loan_date = COALESCE((v_updates->>'end_loan_date')::date, l.end_loan_date),
        status = COALESCE((v_updates->>'status')::public.asset_loan_status, l.status),
        -- A loan can be closed before its start date, but the table requires
        -- return_date >= start_loan_date.
        return_date = CASE WHEN v_updates ? 'return_date'
                           THEN GREATEST((v_updates->>'return_date')::date, l.start_loan_date)
                           ELSE l.return_date END,
        updated_by = p_actor_id,
        version = l.version + 1
    WHERE l.asset_loan_id = p_asset_loan_id
    RETURNING * INTO v_loan;
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.loan_item_id), '[]'::jsonb) INTO v_items
  FROM public.asset_loan_item i
  WHERE i.asset_loan_id = p_asset_loan_id;

  RETURN jsonb_build_object('loan', to_jsonb(v_loan), 'items', v_items);
END;
$$;

COMMIT;
