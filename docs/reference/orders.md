# Orders

`src/screens/Orders.tsx`, lazy-loaded; phone: More > Orders, desktop: Orders in the sidebar

- Things bought and not yet delivered.
  - Header: "5 on the way · 1 arriving today · 1 late" (`ordersSummary`) and a + button (Add order on desktop).
  - On the way / Done switch with counts
- Radar cards use local illustrations for headphones, shelves, shoes, coffee beans and phone cases, with a generic package otherwise.
  - The tiles and status pills use blue for Ordered, purple for Shipped, amber for Out for delivery, red for Delayed, green for Arrived and grey for Returned/Cancelled (`src/screens/orders.css`).
  - More and the sheet keep their status dots (`src/index.css`).
  - The desktop Delivery details panel shows the focused or opened order, falling back to the first visible one.
  - The stages come from `deliveryProgress` in `src/lib/orders.ts`, without any tracking requests.
  - Delayed replaces Shipped.
  - Returned and Cancelled follow Ordered directly.
  - The panel and the card share Mark arrived.
  - Opening a card still goes straight to the edit sheet.
- On the way: four tiles (Out for delivery, Delayed, Shipped, Ordered, with counts) that filter to one status when tapped; then a group per status in that order, each soonest first, undated last (`outstandingGroups`).
  - Done: arrived, returned and cancelled, most recent first (`doneOrders`)
- Card: item and status pill; store · #order number; when it arrives (`orderTiming`: "Arrives tomorrow", "Arrives Sun, Nov 15 · in 2 days", windows "Arrives Nov 18 – 20 · in 5 days" / "Arrives by Tue, Nov 17", "Arriving today" for out for delivery, red "Expected Nov 10 · 3 days late" once the date or window end has passed, "No delivery date yet"; done ones say "Arrived yesterday, 10:18 AM"); the adding agent and carrier · tracking number.
  - Footer: Track (the tracking link, else one built for UPS, USPS, FedEx and DHL from the tracking number, `trackingHref`; else View order with the order link) and Mark arrived (outstanding only; Undo for 8 seconds puts back the old status and its time)
- On the phone, swipe left on an order in Done (arrived, returned or cancelled) to reveal Delete and open the existing confirmation sheet; Cancel keeps it.
  - Outstanding orders and desktop cards have no swipe action.
  - Uses `SwipeRow` in `src/screens/Orders.tsx`.
- Tapping a card opens `OrderSheet` (`src/components/OrderSheet.tsx`): item, store, status chips, Arrives and Latest dates (Latest only with Arrives; same day = no window), carrier, tracking number and link, order number and link, notes, who added it; Delete (confirmed), Cancel, Save.
  - + opens it empty.
  - Rules (`checkOrder` in `src/lib/orders.ts`, shared with the MCP tools): item required (max 200), links http(s), dates `YYYY-MM-DD`, loose status words accepted (`cleanStatus`: delivered → arrived, canceled → cancelled, in transit → shipped).
  - A status change stamps `statusAt`
- Live list saved on the device (`dataCache` part `orders`), changes shown at once (`useOptimisticList`, `src/lib/useOrders.ts`; Mark arrived writes only status, statusAt and statusBy so it can't overwrite an agent's update).
- Push when an agent adds an order or changes its status (notify function, `orderNote` in `notify/plan.ts`): "Out for delivery: Running shoes" / "Nike · Arriving today", or "New order: Desk lamp" / "Shipped · Amazon · Arrives tomorrow" within a minute of it being added.
  - Only orders with `statusBy` set (agents' changes; the app clears it) and a `statusAt` in the last hour (`ORDER_WINDOW`), once per status and time (log key `order:<id>:<status>:<statusAt>`, so a status that changes back is pushed again).
  - The arrival line comes from `arrivalTiming(order, today)` with the app's day, since Lambda runs in UTC.
  - Tapping opens `/?page=orders` (`targetFromUrl` / `useOpenFromNotification` in `src/lib/openFromNotification.ts`); tag `order:<id>`, so a newer update replaces the old notification.
  - Setting: Order updates (`NotificationSettings.ordersEnabled`, null = on) Demo orders in `mockOrders`.
  - Agents read, add and update them with the MCP order tools.
  - Kept until deleted (cleanup doesn't touch them)
