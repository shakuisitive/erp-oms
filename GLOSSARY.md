# Order Management

Tracks stock across a warehouse and an outlet, and the orders those locations fulfil.

## Language

### Inventory and stock

**Inventory**:
The name of the module (area of the app) that deals with **Stock**. Never used to mean a quantity.
_Avoid_: using "inventory" as a synonym for stock ("inventory of 5", "add inventory")

**Stock**:
Physical units of a product that exist at a place. Always measured as a quantity.
_Avoid_: inventory, goods

**Stock movement**:
A single recorded change in **Stock**: a quantity of one product moving into, out of, or between places. Never edited or deleted once recorded.
_Avoid_: stock change, transaction, adjustment (when meaning any change)

**Stock level**:
The quantity of **Stock** of one product at one place at a given moment, as the sum of all its **Stock movements**. Shown as the "On hand" column next to **Reserved** and **Available**, but never called that anywhere else.
_Avoid_: on hand (outside that column heading), inventory level, stock count, balance

**Reserved**:
The quantity of a **Variant** at a **Location** promised to Pending **Fulfilments**. It is still physically there.
_Avoid_: allocated, committed, held

**Available**:
The **Stock level** minus **Reserved**: what new **Orders** and **Dispatches** may use.
_Avoid_: free stock, sellable, ATP

### Locations

**Location**:
A physical place where **Stock** is kept. There are two: the **Warehouse** and the **Outlet**.
_Avoid_: site, store, branch, domain

**Warehouse**:
The **Location** that receives all incoming **Stock** and ships online **Orders**.
_Avoid_: e-commerce (as a place name), DC, depot

**Outlet**:
The **Location** that is a physical shop, stocked by **Stock transfers** from the **Warehouse**.
_Avoid_: shop, store, retail

**In transit**:
**Stock** that has been **Dispatched** from the **Warehouse** but not yet **Received** at the **Outlet**. It counts towards neither **Location**.
_Avoid_: on the way, pending

### Catalogue

**Product**:
A general item for sale as defined in Shopify, such as "T-shirt". Never counted directly; its **Variants** are.
_Avoid_: item, article

**Variant**:
One specific version of a **Product**, such as "T-shirt, Red, M". The thing **Stock** is counted in.
_Avoid_: SKU (when meaning the thing itself), option, item

**SKU**:
The code that identifies a **Variant**.
_Avoid_: product code, barcode

**Price**:
The current selling price of one unit of a **Variant**, as set in Shopify, in the store's single currency.
_Avoid_: cost, rate

**Archived variant**:
A **Variant** that Shopify no longer lists as active: deleted there, or its **Product** is draft or archived. It is kept for history, but can't be used on new **Orders** or **Goods receipts**.
_Avoid_: deleted variant, inactive

### Inbound

**Goods receipt**:
A record that **Stock** from a **Supplier** physically arrived at the **Warehouse**, listing **Variants** and quantities.
_Avoid_: inbound (as a noun), GRN, delivery, purchase

**Supplier**:
The business that a **Goods receipt** came from, known by name only.
_Avoid_: vendor, seller

### Stock transfers

**Stock transfer**:
A movement of **Stock** from the **Warehouse** to the **Outlet**, made of a **Dispatch** and a later **Receive**. It is either Dispatched or Received.
_Avoid_: transfer order, shipment, replenishment

**Dispatch**:
The step of a **Stock transfer** where **Stock** leaves the **Warehouse** and becomes **In transit**.
_Avoid_: send, ship

**Receive**:
The step of a **Stock transfer** where the **Outlet** takes in the full **In transit** quantity.
_Avoid_: accept, check in

### Orders

**Order**:
A customer's request for one or more **Variants**, entered in this app, arriving through one **Channel**.
_Avoid_: sale, purchase, transaction

**Channel**:
The sales route an **Order** arrived through: **Online** or **In-store**. A **Channel** is not a **Location**.
_Avoid_: domain, source, platform, "Outlet" (as a channel name)

**Online**:
The **Channel** for **Orders** placed remotely and shipped to the **Customer**. Its **Home location** is the **Warehouse**.
_Avoid_: e-commerce, web

**In-store**:
The **Channel** for **Orders** placed in person at the shop. Its **Home location** is the **Outlet**.
_Avoid_: walk-in, POS, retail, outlet

**Home location**:
The **Location** a **Channel** takes **Stock** from first when an **Order** is **Allocated**.
_Avoid_: default location, primary location

**Allocation**:
Deciding, for each **Order line**, how many units each **Location** will supply. It is fixed when the **Order** is confirmed.
_Avoid_: assignment, routing, sourcing

**Customer**:
The person an **Order** is for, known by name (and address for online **Orders**). Not an account.
_Avoid_: client, buyer, user

**Order line**:
One **Variant**, a quantity and a **Unit price** within an **Order**.
_Avoid_: item, line item, row

**Unit price**:
The **Price** of a **Variant** copied onto an **Order line** when the **Order** is created. It does not change if the **Price** changes later.
_Avoid_: price (on an order line), cost

**Line total**:
The **Unit price** times the quantity of an **Order line**.
_Avoid_: subtotal, amount

**Order total**:
The sum of an **Order**'s **Line totals**. No tax, discount or shipping.
_Avoid_: grand total, amount due

**Fulfilment**:
The part of an **Order** that one **Location** must pick and hand over or ship, as decided by **Allocation**. An **Order** has one **Fulfilment** per **Location** it uses. A **Fulfilment** is Pending, Fulfilled or Cancelled, and is completed all at once.
_Avoid_: shipping, delivery, dispatch (reserved for **Stock transfers**), pick list

**Order status**:
Where an **Order** stands, following from its **Fulfilments**: Confirmed (none Fulfilled), Partially fulfilled, Fulfilled (all Fulfilled), or Cancelled. Only a Confirmed **Order** can be cancelled, and a confirmed **Order** is never edited.
_Avoid_: order state, stage

### Documents

**Document**:
A **Goods receipt**, **Stock transfer** or **Order**: a business record that causes **Stock movements** or **Reserved** stock.
_Avoid_: record, transaction, voucher

**Document number**:
The human-readable identifier of a **Document**: GR- for **Goods receipts**, TR- for **Stock transfers**, ORD- for **Orders**, followed by a sequence number.
_Avoid_: ID, reference, code

**Split fulfilment**:
**Fulfilment** of one **Order** from both **Locations**.
_Avoid_: partial shipment, multi-location order
