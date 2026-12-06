// Reusable SQL fragments for repair-order money. `r` = repair_orders alias.
export const PAID_LATERAL = `left join lateral (
  select coalesce(sum(case when p.kind = 'refund' then -p.amount else p.amount end), 0)::numeric as paid
    from payments p where p.repair_order_id = r.id
) pay on true`;

export const DUE_EXPR = `(case when r.status in ('cancelled','unrepairable') then coalesce(r.final_cost, 0)
  else coalesce(r.final_cost, r.estimated_cost, 0) end)`;

export const BALANCE_EXPR = `greatest(${DUE_EXPR} - pay.paid, 0)`;

/** Signed revenue of a payment row aliased `p` (refunds count negative). */
export const SIGNED_AMOUNT = `(case when p.kind = 'refund' then -p.amount else p.amount end)`;

/** Start of a Manila calendar day given a 'YYYY-MM-DD' parameter. */
export const manilaDayStart = (param: string) => `((${param})::date::timestamp at time zone 'Asia/Manila')`;
