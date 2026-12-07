# AUTOFIT sales funnel and customer acquisition

## Current customer journey

1. **Discovery:** homepage and category chips lead visitors into the product catalogue.
2. **Evaluation:** search, category filters, sorting, product quick view, specifications, stock, and prices help the shopper assess an item.
3. **Intent:** favourites and add-to-cart actions retain product interest.
4. **Checkout:** the cart collects the buyer's contact and delivery details and creates an order with an idempotency key.
5. **After purchase:** the confirmation screen gives an order number; the buyer can later check status using the order number and the last four phone digits.

## Changes implemented in this update

- The mobile catalogue shows two product cards per row, with shorter image panels and tighter spacing for narrow screens.
- Product uploads accept common raster formats (JPEG, PNG, WebP, GIF, BMP, TIFF); the server validates actual image content, applies a pixel limit, and normalizes uploads to WebP.
- Database initialization no longer repopulates demo products just because an administrator emptied the catalogue.

## Production conversion work that needs real business inputs

These must not be guessed or filled with dummy details:

- **Delivery:** publish the actual delivery areas, delivery prices, and estimated delivery dates before the buyer submits an order.
- **Payment:** the current checkout creates an order request; it does not charge a card or confirm an online payment. Select a payment provider and implement server-side payment verification/webhooks before advertising online payment.
- **Trust and compliance:** publish the real seller/contact details, privacy policy, returns/exchange terms, and warranty conditions. Do not claim free delivery, instant dispatch, or a return period unless the business can honour it.
- **Analytics:** connect the real analytics property (for example, GA4 or Yandex Metrica) and configure consent before collecting tracking data. Track `view_item`, `add_to_cart`, `begin_checkout`, and `purchase`; use a unique order ID for purchase de-duplication. Do not send names, phone numbers, or delivery addresses to analytics.
- **Acquisition:** use tagged campaign URLs (UTM parameters), measure add-to-cart and purchase rates by channel, and spend more only after a channel produces completed orders at an acceptable acquisition cost.
- **SEO:** the current product detail is a JavaScript quick-view dialog rather than a separately crawlable product page. For dependable organic product discovery, add indexable product URLs rendered in the initial HTML (SSR or static generation), canonical URLs, an XML sitemap, and accurate `Product`/`Offer` structured data with real price and availability. Then verify pages and product enhancements in Search Console.

## References

- Google Search Central, [ecommerce SEO guidance](https://developers.google.com/search/docs/specialty/ecommerce)
- Google Search Central, [merchant listing structured data](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing)
- Baymard Institute, [cart and checkout usability research](https://baymard.com/research/checkout-usability)
- Baymard Institute, [mobile ecommerce UX research](https://baymard.com/research-articles/mobile-commerce-design)
