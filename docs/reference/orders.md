# Orders

`src/screens/Orders.tsx`, lazy-loaded; phone: More > Orders, desktop: Orders in the sidebar

- Things bought and not yet delivered.
  - Header: "5 on the way · 1 arriving today · 1 late" (`ordersSummary`) and a + button (Add order on desktop).
  - On the way / Done switch with counts
- On the way: Late, Today, then Coming up, one card per group (`ordersByArrival` in `src/lib/orders.ts`).
  - Late: past the date or the window's end, and every Delayed order, whatever its date.
  - Today: out for delivery, due today, or inside a delivery window.
  - Coming up: the rest, undated last.
  - An order is in the first group that fits. Groups are soonest first (by the last day of a window) and empty ones are hidden.
  - `ordersSummary` counts from the same groups, so the header and the Late group agree. More and the desktop rail count the same Late group (`lateOrdersWords` in `src/lib/railCounts.ts`).
  - `outstandingGroups` (by status) remains for `get_orders`. The tool's `late` flag covers only missed dates (`isLate`).
- Done: arrived, returned and cancelled, most recent first (`doneOrders`)
- Each order is one row (`OrderRow` in `src/screens/Orders.tsx`).
  - Second line: store, carrier when it isn't the store, and the status in words (`orderRowText`). Done orders add when.
  - Right: the short arrival (`arrivalLabel`): "2 days late", "Today", "Wed 23", "Fri 25 – 27", "No date".
  - Local artwork with a generic package fallback (`illustrations` and `ParcelArt`).
- Track, View order and Mark arrived (`src/components/OrderActions.tsx`)
  - Shown under each Late and Today row, and at the top of every saved order's sheet. Done orders only get the link.
  - Track is the tracking link, else one built for UPS, USPS, FedEx and DHL from the tracking number (`trackingHref`). Without either, View order opens the order link (`orderLink`).
  - Mark arrived offers Undo for 8 seconds, which puts back the old status and its time.
  - In the sheet, Mark arrived is disabled while there are unsaved edits, since it saves only the status.
- The desktop Delivery details panel shows the focused or opened order, falling back to the first visible one.
  - The stages come from `deliveryProgress` in `src/lib/orders.ts`, without any tracking requests.
  - Delayed replaces Shipped.
  - Returned and Cancelled follow Ordered directly.
  - Its full arrival wording comes from `orderTiming`, red when late. Out for delivery means arriving today.
  - Its status words' colours follow `data-order-status` in `src/screens/orders.css`. The sheet keeps its status dots (`src/index.css`).
- On the phone, swipe left on an order in Done (arrived, returned or cancelled) to reveal Delete and open the existing confirmation sheet; Cancel keeps it.
  - Outstanding orders and desktop rows have no swipe action.
  - Uses `SwipeRow` in `src/screens/Orders.tsx`.
- Tap to edit in `src/components/OrderSheet.tsx` (`OrderSheet`).
  Latest requires Arrives.
  Equal dates mean no window.
  Confirm Delete.
  `+` opens an empty sheet.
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
