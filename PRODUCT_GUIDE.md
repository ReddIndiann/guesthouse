# Guestplace — Product Pitch & User Manual

> **Hospitality Operating System built for Guest Houses, Boutique Hotels, Airbnbs, and Resorts.**
> Manage walk-ins, advance bookings, rooms, housekeeping, shift cash drawers, petty cash, and guest communications from one clean dashboard.

---

## Part 1: Sales Pitch & Key Talking Points

### One-Line Pitch
**Guestplace** replaces paper logbooks, messy spreadsheets, and bloated legacy hotel software with a fast, modern front-desk system built for how real guesthouses, hotels, and short-stay apartments actually operate.

### Why Property Owners Switch to Guestplace
1. **Built for Real Local Operations (₵ Cedis, MoMo & WhatsApp)**
   - Tracks **Cash, Mobile Money (MTN, Telecel, AT), Card, and Bank Transfer** with transaction references.
   - Sends **WhatsApp check-in receipts**, **digital guest folios**, and **waitlist opening alerts** in one tap.
   - Tracks real operational expenses including **Generator Fuel, ECG Electricity, Water Supply, Cleaning Supplies, and Maintenance**.
2. **Stops Front-Desk Revenue Leakage**
   - Every shift has a **Cash Drawer Handover** comparing expected vs. counted cash.
   - Standard room rates are calculated automatically; when staff negotiate or discount a rate, **Custom Price Overrides require a reason and are automatically logged in the Activity Audit Log** (`₵250 → ₵220 · Regular guest`).
   - Role-Based Access Control (RBAC) restricts who can edit rates, view financial reports, cancel bookings, or manage staff.
3. **Adapts to Any Property Model — Not One-Size-Fits-All**
   - **Guest Houses & Lodges:** Flexible **1–23 hour** short-stay tiers (e.g. 1h, 2h, 3h, 4h, 6h Half Day, 12h), extra-hour rates, full-day/overnight stays, and *"Ending soon"* checkout alerts.
   - **Boutique Hotels:** Standard, Deluxe, Executive Suite, plus **unlimited custom room tiers**, nightly folios, and advance reservations.
   - **Airbnb / Short-Stay Apartments:** Nightly & weekend rates, one-time turnover cleaning fees, security deposits, per-unit custom rates, and **self check-in Door / Keybox PINs** printed on receipts & folios.
   - **Resorts & Retreats:** Chalets, oceanfront villas, luxury suites, custom tiers, and multi-night stays.
4. **Zero Double-Bookings & Zero Lost Leads**
   - Live date-and-time conflict detection shows which rooms are free *before* you pick a room.
   - When dates are fully booked, staff save the guest to a **Waitlist**; if someone cancels or checks out early, Guestplace automatically flags the opening with **1-click WhatsApp alert** and **1-click conversion to a booking**.
5. **Instant Public Guest Page (No Extra Website Needed)**
   - Every branch gets a shareable **Public Stay Page** (`/stay/{propertyId}`) showing live availability, real amenities, WhatsApp booking buttons, and Google Maps directions—with a toggle to either **Show rates publicly** or keep prices private (**"Available on Request"**).
6. **Multi-Branch Ready**
   - Owners with multiple locations can switch branches from one account, set unique rates/branding per branch, and scale under **Starter, Growth, or Enterprise** branch quotas.

### Quick Comparison by Property Type

| Feature | Guest House / Lodge | Boutique Hotel | Airbnb / Apartments | Resort / Retreat |
|---|---|---|---|---|
| **Pricing Model** | Flexible 1–23h tiers + Full Day | Nightly tiers + Unlimited custom tiers | Nightly + Cleaning Fee + Deposit | Nightly Villa / Suite tiers |
| **Walk-in Speed** | 3-step Walk-in with hour quick-taps | Instant nightly check-in | Instant unit check-in + Door PIN | Instant stay check-in |
| **Mixed Rooms on Same Floor** | AC, Non-AC, Suites, Custom Categories & Room Notes | Standard, Deluxe, Suite, Custom Tiers & Room Notes | Per-unit custom nightly rate & Door PIN | Chalets, Villas, Suites & Custom Notes |
| **Guest Experience** | WhatsApp receipts, Digital Folio, QR Feedback | WhatsApp receipts, Digital Folio, QR Feedback | Keyless Door PIN on Folio & Receipt | WhatsApp receipts, Digital Folio |

---

## Part 2: Complete Feature Directory

### Front Desk
- **Today Dashboard (`/`):** Real-time Occupancy %, Free Rooms, Arrivals, Today's Cash (Billed / Collected / Due), *Ending Soon* alerts, *Waitlist Opening* alerts, 1-click **Check in**, 1-click **Check out** (with payment settlement), 1-click **Mark ready** for cleaned rooms, and upcoming reservations preview.
- **Rooms / Units (`/rooms`):** Grouped visually by floor with status filters (*All, Free, Busy, Booked, Cleaning, Maintenance*). Individual rooms support independent AC/Non-AC settings, capacity, bed type, rate tier / custom category, custom price override, condition notes, door PIN, and amenity chips.
- **Reservations (`/bookings`):**
  - **List view** with instant search (guest name, phone, email, room number) and status filters.
  - **Calendar view** showing weekly room occupancy.
  - **Waitlist view** tracking guests waiting on full dates with live *"X rooms now available"* badges, WhatsApp alert, and 1-click booking conversion.
  - Full stay amendments: extend stay, add extra charges (minibar, laundry, damages), change room, record partial/full payments, cancel, print receipt, or share digital folio.
- **Guests (`/guests`):** Guest directory with contact details, Ghana Card / ID number, and stay history.
- **Quick Sidebar Actions:** Always-accessible **+ Walk-in**, **+ Book ahead**, **Shift / Cash Drawer**, and **Log Petty Cash / Expense** buttons.

### Operations & Finance
- **Housekeeping & Maintenance (`/housekeeping`):** Automatic cleaning checklists generated on checkout, staff task assignment, average room turnover time tracking, maintenance ticket reporting & resolution, and shift scheduling.
- **Messages & Feedback (`/messages`):** Guest communication log, reusable message templates, and Guest Suggestion Box inbox with unread counts.
- **Cash & Reports (`/reports`):**
  - **Revenue & Occupancy:** Weekly/monthly revenue, occupancy, rate-type breakdowns, net operating income, Night Audit snapshots, and Activity Audit Log.
  - **Shift Handover & Drawer:** Opening float, cash/MoMo/card collections, counted closing cash, variance tracking, and handover notes.
  - **Petty Cash & Expenses:** Categorized branch expense ledger (Generator Fuel, ECG Electricity, Water, Supplies, Maintenance, Food & Beverage, Staff Welfare).

### Guest-Facing Self-Service Links
- **Public Guest Page (`/stay/:propertyId`):** Live availability count, real room amenities, optional public rate cards (or *"Available on Request"* inquiry card), front-desk call button, WhatsApp booking button, and Google Maps link.
- **Digital Guest Folio (`/folio/:token`):** Live itemized bill, payment status, Wi-Fi password, Airbnb Door PIN, and post-checkout feedback prompt.
- **QR Suggestion Form (`/suggestions/:token`):** Printable QR code in Branch Settings so guests can scan and leave private ratings/feedback straight to management.

### Administration & Security
- **Admin Setup Checklist:** Appears automatically for Admin roles on initial login with direct links to finish setup, plus an intermittent **24-hour "Remind me tomorrow"** reminder until all 5 steps are complete.
- **Staff & Roles (`/access`):** Role-Based Access Control (RBAC) with built-in templates (*Administrator, Manager, Receptionist, Viewer*), custom roles, staff groups, and per-branch staff creation.
- **Branch Settings (`/settings`):** Operating model switcher, branch profile, custom brand theme & accent colors, guest Wi-Fi & self-check-in info, public rate visibility toggle, editable/toggleable rate categories, unlimited custom room categories, flexible 1–23h hour tiers, and QR feedback generator.
- **Platform Super Admin Portal (`/admin`):** Waitlist approval/rejection, unique invite link generation, plan & branch quota management, organization suspension/reactivation, and cross-property oversight.
- **Data Privacy:** Public stay pages and invite links read exclusively from sanitized public collections (`publicProperties`, `publicInvites`) — private fields (`wifiPassword`, `doorCode`, staff records, guest info, and bookings) are locked behind authenticated Firestore rules.

---

## Part 3: User Manual — Step-by-Step Instructions

### A. First-Time Setup Guide (Owners & Administrators)

When you first log in after accepting your invitation link, the **Admin Setup Guide** appears at the top of the **Today** dashboard. It tracks 5 setup steps and will remind you every 24 hours until setup is complete.

#### Step 1: Complete Branch Profile & Contact Details
1. Click **Set up profile →** (or go to **Management → Branch Settings**).
2. Confirm your **Property name**, **Address**, and **Front Desk Phone** (use a WhatsApp-enabled number so guests can message you directly).
3. Set your standard **Check-in** and **Check-out** times and choose a **Brand Theme / Accent Color**.

#### Step 2: Configure Operating Model & Room Rates
1. At the top of **Branch Settings**, confirm your **Operating Model**: *Guest House / Lodge*, *Boutique Hotel*, *Airbnb / Apartments*, or *Resort / Retreat*.
2. Under **Public Guest Page Rate Visibility**, choose:
   - **Show rates publicly** — guests see your room categories and prices on your public link.
   - **Keep rates private ("Available on Request")** — hides prices publicly and prompts guests to WhatsApp/Call your front desk.
3. Configure your rates:
   - **Guest Houses:** Rename any category heading & description, uncheck **Offered at this branch** for categories you don't have, set **Full day / Overnight** and **Extra hour rate**, customize **Short-stay hour tiers (1–23h)**, or click **+ Add custom room category** for extra categories (e.g. *VIP Room*, *Family Room*).
   - **Hotels / Resorts:** Rename Standard / Deluxe / Executive Suite, set nightly rates, toggle unused tiers off, or click **+ Add custom room tier**.
   - **Airbnb / Apartments:** Set Nightly rate, Weekend rate, Turnover cleaning fee, and Security deposit.
4. Click **Save settings**.

#### Step 3: Add Guest Wi-Fi & Check-in Info
1. In **Branch Settings**, enter your **WiFi password** (and for Airbnb, your **Default Door / Keybox PIN** and **Self Check-in Instructions**).
2. Click **Save settings**. These appear automatically on guest folios and receipts (never on public pages).

#### Step 4: Add Your Rooms / Units
1. Go to **Front Desk → Rooms** (or **Units**) and click **+ Add room**.
2. Enter **Room number**, **Floor**, **Capacity**, **Room type**, and **Air conditioning**.
3. For rooms with different conditions on the same floor:
   - Pick a **Rate tier** (Hotels/Resorts) or **Pricing category** (Guest Houses with custom categories).
   - Optionally enter a **Custom Rate (₵)** to override the branch default for that specific room.
   - Add **Condition / Front-desk notes** (e.g. *"Balcony · Pool view"* or *"Smaller room · Fan backup"*).
   - Tap the **Amenity chips** (*WiFi, TV, Fridge, Hot Water, Balcony...*) or type custom ones.
4. Click **Save & Add Another** to rapidly add multiple rooms on the same floor, or **Add room** when finished.

#### Step 5: Invite Your Staff & Assign Roles
1. Go to **Management → Staff & Roles**.
2. Create accounts for your **Receptionists**, **Managers**, and **Housekeeping** staff and assign them the appropriate role.
3. Optional: Click **Preview Public Guest Page ↗** in the sidebar to see how your branch looks to guests, and share that link on WhatsApp, Instagram, or Google Maps.

---

### B. Daily Front-Desk Playbook (Receptionists)

#### 1. Start Your Shift
1. At the start of your shift, click **Start Shift · Cash Drawer** in the sidebar.
2. Enter your **Opening Cash Float** (starting cash in the drawer) and start the shift.

#### 2. Checking In a Walk-in Guest
1. Click **+ Walk-in** in the sidebar (or click any free room on **Rooms** and choose **Walk-in**).
2. **Pick a room:** Tap any available room.
3. **Choose stay duration & rate:**
   - For Guest Houses: tap **By the hour** (pick a quick hour tier or use `− / +` for any **1–23 hours**) or **Full day** (pick number of days).
   - For Hotels / Resorts / Airbnbs: choose the number of nights.
   - *Need to adjust the price?* Click **Adjust / custom price**, enter the agreed amount, and pick or type a short **reason** (logged automatically for management).
4. **Enter guest & payment details:** Enter Guest Name, Phone (WhatsApp), optional Ghana Card / ID, choose **Cash / MoMo (MTN, Telecel, AT) / Card / Bank**, enter amount paid, and click **Check in & print receipt**.
5. Share the receipt via **WhatsApp** or copy the **Digital Folio link** for the guest.

#### 3. Booking Ahead (Advance Reservations) & Waitlist
1. Click **+ Book ahead** in the sidebar.
2. Choose **Stay type** and **Check-in / Check-out dates** first — Guestplace immediately checks live availability and shows how many rooms are free for that slot.
3. **If rooms are available:** Pick an open room (booked rooms are disabled automatically), enter guest details, optional advance deposit, and click **Book**.
4. **If fully booked (or the guest wants a specific booked room):**
   - The form switches to **Add Guest to Waitlist** (or click **Join waitlist**).
   - Pick the guest's AC or room preference, enter their **Name** and **WhatsApp Phone**, and click **Save to Waitlist**.

#### 4. Handling Cancellations & Waitlist Opening Alerts
- When a booking is cancelled or a room becomes free for a waitlisted date, an emerald **Opening Alert** banner appears automatically on **Today** and **Reservations**.
- Click **Alert via WhatsApp** to message the waitlisted guest immediately with a pre-filled opening message.
- Once they confirm, click **Book now** — their details and an open room are pre-filled automatically, and saving converts them into a confirmed reservation.

#### 5. Arrivals, Departures & Checkout Settlement
- Open **Today** to see **Today's Arrivals** and **Today's Departures**:
  - Click **Check in** directly on arriving guests.
  - Click **Check out** on departing guests (or *Ending soon* alerts). If there is an unpaid balance, the **Checkout Settlement** modal lets you collect the remaining amount (Cash / MoMo / Card) and automatically creates a housekeeping task for the room.
- To find any booking quickly, open **Reservations** and type the guest's **name, phone, or room number** into the search bar.

#### 6. Logging Petty Cash & Closing Your Shift
- Paid for generator fuel, water, or cleaning supplies during your shift? Click **Log Petty Cash / Expense** in the sidebar, pick the category, enter the amount and payment method, and save.
- At shift end, click **Active Shift · Cash Drawer**, count your physical cash, enter **Closing Cash** + handover notes, and close the shift.

---

### C. Housekeeping & Maintenance Workflow
1. Whenever a guest checks out, the room automatically switches to **Cleaning** and a checklist task appears under **Operations → Housekeeping** (with a live amber count badge in the sidebar).
2. Staff open **Housekeeping** (or tap **Mark ready** on **Today** / **Rooms**), check off items (*Change linens, Clean bathroom, Restock towels, etc.*), and complete the task—returning the room to **Free**.
3. If something is broken (e.g. AC fault, plumbing leak), log a **Maintenance Ticket** under **Housekeeping** to mark the room under maintenance until resolved.

---

### D. Multi-Branch & Platform Administration
- **Adding Branches (Org Admins):** Click the branch selector at the top of the sidebar → **+ Add Branch** (up to your plan's branch quota). Each branch has its own rooms, rates, theme, staff, and public stay link.
- **Platform Admin (`/admin`, Super Admins only):**
  - Review incoming waitlist applications on **Organizations** → **Approve** (auto-creates their primary branch and generates a secure onboarding invite link) or **Reject**.
  - Click **Invite link** anytime to copy/share an owner's activation link.
  - Adjust plans (`starter` / `growth` / `enterprise`) and branch quotas, or **Suspend / Reactivate** workspaces in real time.
