# Fresh Flower Decoration

Scheduled fresh flower set-ups in Bengaluru, quoted on WhatsApp. One source of
truth: `src/data/flowerDecoration.ts` (sections, per-design facts, packages,
WhatsApp drafts, hub landing copy). Catalogue records: category
`Flower Decoration` in `src/data/productCatalog.ts`.

## Range

| Section | Design | Slug | Unit |
| --- | --- | --- | --- |
| Door Flower Decoration | Fresh Flower Door Corner | `fresh-flower-door-corner` | per doorway |
| Door Flower Decoration | L-Shaped Door Flower Decoration (header and one side) | `l-shaped-door-flower-decoration` | per doorway, left or right drop |
| Door Flower Decoration | Full Floral Entrance Frame (top and both sides) | `full-floral-entrance-frame` | per entrance |
| Door Flower Decoration | Traditional Flower Swag Entrance (layered swags, optional side drops) | `traditional-flower-swag-entrance` | per entrance |
| Pooja Backdrop Flowers | Marigold & White Flower Pooja Frame | `marigold-white-pooja-frame-flowers` | per shrine frame |
| Table & Reception Flowers | Low Table Centrepiece (Pink Rose, or Coral Gerbera & Rose) | `low-table-flower-centrepiece` | per table |
| Table & Reception Flowers | Reception Desk Flower Pair | `reception-desk-flower-pair` | per counter |

Packages (no product records): **Door + Pooja Flowers** (door corner + pooja
frame, for a gruhapravesha) and **Office Opening Flowers** (door corner +
reception pair). A package is shown only while every design in it is published.

Colours are options within each design. The three entrance designs' drafts
ask for opening width and height, set-up time and a venue photo, and state what
the quote confirms (coverage, frame supply or rental, fitting, removal).

Outside this range: freestanding arches, wall décor, floor-standing florals
(quoted separately as styling). The premium basket, Table Decor add-on and Fresh
Flower Toran keep their records and URLs.

## Where it shows

- `/categories/events` is the hub and canonical URL. It becomes "Fresh Flower
  Decoration" (title `Fresh Flower Decoration in Bengaluru | Fresh Petals`) as
  soon as one design is published; with none published it renders as before.
  `/categories/flower-decoration` (the stored category) is canonical to it.
- Collection directory: "Fresh flower decoration (Bengaluru)" while a design is published.
- `/categories/corporate-floral-gifting`: "Flowers for office openings and events".
- `/occasions/housewarming` and `/occasions/pooja`: links to the published door and pooja designs.
- City shop views other than Bengaluru leave the designs out.

## Enquiries

Quote-only (`QUOTE_ONLY_CATEGORIES`), no basket. Every "Request a quote" link
uses the shared enquiry gate (`src/utils/productEnquiry.ts`): the recipient city
is required, and `data-enquiry-cities="bengaluru"` blocks any other city with
the message in `DECORATION_CITY_MESSAGE` (no WhatsApp, no analytics event).
Drafts name the design or package and ask for event date and locality; doorway
and pooja jobs add approximate width, set-up time and a photo to attach in
WhatsApp; table and counter jobs ask how many. The closing line asks to confirm
fitting, rental and removal, and states this is a scheduled set-up, not 2-hour
delivery.

## Reference images (current)

Until we photograph our own work, each design uses a photograph of a similar
set-up by someone else, chosen by the owner from the supplied `wall` folder.
They are reviewed as "illustrative" (never in the image sitemap), shown
uncropped with any visible credit intact, and labelled on cards and product
pages with what Fresh Petals actually quotes (`REFERENCE_IMAGES` in
`src/data/productPhotos.ts`):

| Design | Source photo | Label |
| --- | --- | --- |
| Fresh Flower Door Corner | `download (5).jpeg` | Reference image |
| L-Shaped Door Flower Decoration | `Diwali Preet Sammelan & Shri_ Baba Gangaram Bhajan Sandhya - Kolkata (26 October 2025).jpeg` | Reference image |
| Full Floral Entrance Frame | `download (6).jpeg` | Reference image |
| Traditional Flower Swag Entrance | `Home flowers decorations ideas by Sagar florist.jpeg` (larger set-up than quoted) | Reference image |
| Marigold & White Flower Pooja Frame | `download (4).jpeg` (strung entrance; swag style only) | Flower-style reference |
| Low Table Centrepiece | `Centro de mesa natural, rosas y gerberas coral_.jpeg` | Reference image |
| Reception Desk Flower Pair | `Cómo el diseño floral eleva los eventos corporativos_.jpeg` | Reference image |

Replace each with our own photograph when available (shots below): drop its
`REFERENCE_IMAGES` entry and review it as "product".

## Photos and publication

A design without an image file is a code-only draft: `scripts/seed-range.mjs decoration`
skips any design whose `public/images/flower-decoration/<slug>.webp` is missing
and lists it as "photo needed".

Release order once photographs are in place:

1. Add the WebP at `public/images/flower-decoration/<slug>.webp`, describe it in
   `PHOTO_DESCRIPTIONS` (`src/data/productPhotos.ts`), and run
   `node scripts/generate-image-derivatives.mjs` and
   `node scripts/generate-image-dimensions.mjs`.
2. `node scripts/seed-range.mjs decoration plan`, then `apply` (drafts), then
   `publish`, through the normal production publish flow.
3. Rollback: `node scripts/seed-range.mjs decoration rollback`.

Shots needed (one per design, on a real job, no third-party watermark):

- Door corner: purple and cream cluster at one upper corner of a real doorway,
  short trail across the header, whole door frame in shot.
- Pooja frame: marigold and white shallow swag across the top of a customer's
  shrine frame with two short side drops, deity area clear.
- Low table centrepiece: one low round arrangement on a table in the vessel we
  actually supply; ideally one photo per option (Pink Rose; Coral Gerbera & Rose).
- Reception desk pair: two matching low arrangements on one counter, no floor florals.

## To confirm with the owner before publishing

- How door and frame flowers are fixed, and whether removal is included or quoted.
- The vessel for table and counter arrangements: kept by the customer or a rental collected after the event.
- Set-up lead time and booking notice.
