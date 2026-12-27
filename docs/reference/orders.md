# Orders

`src/screens/Orders.tsx` lazy-loads from More on phone or the desktop rail. `src/lib/orders.ts` shares validation and status rules with MCP.

## Arrival groups, order status and late counts

- Show on-the-way, arriving today and late counts with Add, then the counted On the way / Done switch.
- `ordersByArrival` assigns the first matching group. Late includes missed dates or window ends and all Delayed orders. Today includes out for delivery, due today or inside a window. Coming up holds the rest, undated last.
- Hide empty groups. Sort soonest first by window end. `ordersSummary`, More and rail (`lateOrdersWords` in `src/lib/railCounts.ts`) share Late counts.
- `get_orders` uses `outstandingGroups` by status. Its `late` flag covers only missed dates (`isLate`).
- `doneOrders` sorts arrived, returned and cancelled newest first.

## Rows, tracking and Mark arrived

- `OrderRow` in `src/screens/Orders.tsx` shows store, distinct carrier and status (`orderRowText`). Include when for Done. Put `arrivalLabel` on the right. Use `illustrations` and `ParcelArt` with a generic package fallback.
- `src/components/OrderActions.tsx` shows actions below Late and Today rows and atop saved order sheets. Done gets only the link.
- `trackingHref` uses the tracking link or builds one from UPS, USPS, FedEx or DHL tracking numbers. Otherwise View order uses `orderLink`.
- Mark arrived saves status alone. Disable with unsaved sheet edits. Undo within eight seconds restores old status and time.

## Desktop delivery details

- Follow the focused or open order, falling back to first visible. `deliveryProgress` in `src/lib/orders.ts` derives stages locally. Delayed replaces Shipped. Returned and Cancelled follow Ordered directly.
- `orderTiming` gives full wording, red for late. Out for delivery means arriving today. Use `data-order-status` in `src/screens/orders.css` for words. Sheets keep dots from `src/index.css`.

## Editing, validation, deletion and saves

- Tap for `src/components/OrderSheet.tsx`. + opens empty. Latest requires Arrives. Equal dates collapse the window.
- `checkOrder` requires item up to 200 characters, HTTP(S) links and YYYY-MM-DD dates. `cleanStatus` maps delivered to arrived, canceled to cancelled and in transit to shipped.
- Confirm deletion. Only Done on phone offers a left swipe for Delete via `SwipeRow`. Cancel preserves the order.
- `src/lib/useOrders.ts` caches the live list as `orders` in `dataCache` and applies `useOptimisticList`. Status changes stamp `statusAt`. Mark arrived writes only status, statusAt and statusBy to preserve concurrent agent edits.
- Keep until deleted. Demo uses `mockOrders`.

## Notifications and agent updates

- Agents read, add and update through MCP. Their status changes set `statusBy`, app edits clear it. `NotificationSettings.ordersEnabled` defaults on.
- `orderNote` in `notify/plan.ts` requires agent attribution and `statusAt` within an hour (`ORDER_WINDOW`). Label New order within a minute of creation. `arrivalTiming` uses the app day even though Lambda runs in UTC.
- Log once per `order:<id>:<status>:<statusAt>` so returning to a status can alert again. Tag `order:<id>` replaces the old notification.
- Open `/?page=orders` through `targetFromUrl` and `useOpenFromNotification` in `src/lib/openFromNotification.ts`.
