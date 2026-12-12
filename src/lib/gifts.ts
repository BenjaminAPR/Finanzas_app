export interface Gift {
  id: string;
  person: string;
  gift: string | null;
  /** Comprado: lo que costó. Pendiente: lo que se piensa gastar, si ya se sabe. */
  amount: number | null;
  bought: boolean;
  created_at: string;
}

export interface GiftSummary {
  bought: Gift[];
  pending: Gift[];
  spent: number;
  /** Monto ya pensado para regalos pendientes. */
  reserved: number;
  /** Presupuesto menos lo comprado. Negativo si se pasó. */
  left: number;
  /** Pendientes que todavía no tienen monto. */
  open: number;
  /** Cuánto alcanza para cada pendiente sin monto. Null si no queda ninguno. */
  perGift: number | null;
}

export function giftSummary(gifts: Gift[], budget: number): GiftSummary {
  const sorted = [...gifts].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const bought = sorted.filter(g => g.bought);
  const pending = sorted.filter(g => !g.bought);
  const sum = (list: Gift[]) => list.reduce((total, g) => total + Number(g.amount ?? 0), 0);
  const spent = sum(bought);
  const reserved = sum(pending);
  const open = pending.filter(g => g.amount === null).length;
  return {
    bought, pending, spent, reserved, open,
    left: budget - spent,
    perGift: open ? Math.max(0, Math.floor((budget - spent - reserved) / open)) : null,
  };
}
