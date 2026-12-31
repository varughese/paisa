import { monthKey, pad, period, shiftMonth, type Expense } from "./pace";

const shops = [
  ["Blue Bottle Coffee", "Coffee", 675],
  ["Whole Foods Market", "Groceries", 4832],
  ["Uber", "Transport", 1840],
  ["Spotify", "Subscriptions", 1199],
  ["Trader Joe’s", "Groceries", 5367],
  ["Sweetgreen", "Dining", 1685],
  ["Target", "Shopping", 2750],
  ["Shell", "Transport", 3818],
  ["Corner Bakery", "Dining", 1240],
  ["The Local", "Bars", 2150],
  ["Bookshop", "Shopping", 2399],
  ["Sushi House", "Dining", 3640],
] as const;

// Fixed purchases keep the demo clock running independently of re-renders.
export function demoExpenses(now: Date, months = 3) {
  const current = monthKey(now);
  const rows: Expense[] = [];
  for (let offset = 0; offset < months; offset++) {
    const month = shiftMonth(current, -offset);
    const last = period(month).days;
    const days = offset ? last : now.getDate();
    for (let day = days; day > 0; day--) {
      const date = month + "-" + pad(day);
      const add = (shop: number, cost?: number) => {
        const [payee, category, usual] = shops[shop];
        rows.push({
          id: date + "-" + rows.length,
          date,
          payee,
          category,
          group:
            category === "Dining" || category === "Coffee" ? "Food" : undefined,
          accountName: shop % 2 ? "Checking" : "Credit card",
          amount: cost ?? usual,
        });
      };
      const age = last - day;
      if (day === 1) {
        add(0);
      } else if (age < 3) {
        if (!age) {
          add(0);
          add(1);
        }
        if (age === 1) {
          add(2);
          add(3);
        }
        if (age === 2) {
          add(4);
          add(5);
        }
      } else {
        const cost = [
          3150, 7350, 5880, 2800, 6600, 3850, 2150, 12460, 3750, 1200, 3680,
          4100, 7450, 3670,
        ][(day - 1) % 14];
        add(
          (day * 7 + Number(month.slice(5))) % shops.length,
          cost - 575 + (day === 2 ? 2475 : 0),
        );
        add(0, 575);
      }
    }
  }
  return rows;
}
