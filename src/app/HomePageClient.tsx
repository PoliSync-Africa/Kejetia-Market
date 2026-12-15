"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Bell, Bike, Building2, Crown, Megaphone, Globe,
  Clock3, ChevronDown, Headphones, Heart, Lamp, Laptop, Menu, Mic, ImagePlus, LoaderCircle, Volume2, Send, MessageCircle,
  PackageCheck, Phone, Search, SlidersHorizontal, ShieldCheck, Shirt, ShoppingBag, ShoppingBasket,
  Smartphone, Sparkles, Star, Store, Truck, UserRound, LogIn, X, Settings, CircleHelp, Flag, Accessibility, LogOut, LayoutGrid
} from "lucide-react";
import { categories } from "@/data/products";
import type { Product } from "@/data/products";
import MarketplaceImage from "@/components/MarketplaceImage";
import AdvertisingTrackedLink from "@/components/AdvertisingTrackedLink";
import VisitorSignInPrompt from "@/components/VisitorSignInPrompt";
import { getPromotionLabel } from "@/lib/product-pricing";
import { trackMarketplaceEvent } from "@/lib/analytics-client";

const iconMap: Record<string, typeof Smartphone> = {
  smartphone: Smartphone, shirt: Shirt, lamp: Lamp, laptop: Laptop, sparkles: Sparkles,
  "shopping-basket": ShoppingBasket, refrigerator: PackageCheck, bike: Bike,
  baby: Heart, car: Truck, book: PackageCheck, "health-beauty": Sparkles,
  "pet-supplies": Heart, "office-supplies": Laptop, "jewelry-watches": Clock3,
  "garden-outdoors": Bike, furniture: Lamp, "food-drinks": ShoppingBasket
};

type Language = "en" | "tw" | "fr";

const translations: Record<Language, Record<string, string>> = {
  en: {
    searchPlaceholder:"Search products, brands and more...", search:"Search", account:"Account", saved:"Saved", bag:"Saved", language:"Language",
    shopByCategory:"Shop by category", todaysFinds:"Today's finds", deals:"Deals & offers", localSellers:"Local vendors", newArrivals:"New arrivals", advertise:"Advertise",
    heroEyebrow:"YOUR MARKETPLACE, REIMAGINED", heroLine1:"Good finds.", heroLine2:"Great prices.", heroLine3:"Right here.",
    heroDescription:"Discover everyday essentials, new favourites and local brands — all in one place.", explore:"Explore the marketplace", sellPrompt:"Have something to sell?",
    shopConfidence:"Shop with confidence", convenientCheckout:"Contact sellers directly",
    categoryEyebrow:"FIND YOUR NEXT FAVOURITE", shopCategory:"Shop by category", categoryDescription:"A little bit of everything, all in one market.", browseAll:"Browse all products",
    productEyebrow:"CURATED FOR YOU", productHeading:"Worth a closer look", productDescription:"Discover interesting finds from marketplace vendors.", items:"items", sortBy:"Sort by", featured:"Featured", topRated:"Top rated", priceLow:"Price: low to high", priceHigh:"Price: high to low",
    loadingProducts:"Loading products…", loadingProductsDescription:"Please wait while we load active listings from approved vendors.", catalogueUnavailable:"Products are temporarily unavailable", catalogueUnavailableDescription:"We couldn’t load the marketplace catalogue. Please try again.", retry:"Try again", emptyCatalogueTitle:"No products listed yet", emptyCatalogueDescription:"There are no active listings from approved vendors right now. Please check back soon, or start selling on Kejetia Online Mall.", startSelling:"Start selling", noMatches:"No matches just yet", tryAnother:"Try another search or explore all categories.", showAll:"Show all products"
  },
  tw: {
    searchPlaceholder:"Hwe nneɛma, brand ne afoforo...", search:"Hwe", account:"Akontaabu", saved:"Nneɛma a wɔakora so", bag:"Nneɛma a wɔakora so", language:"Kasa",
    shopByCategory:"Tɔ nneɛma sɛnea wɔakuw wɔn", todaysFinds:"Nneɛma a ɛwɔ hɔ nnɛ", deals:"Mfaso ne nneɛma a ne bo ate", localSellers:"Mpɔtam hɔ adetɔnfo", newArrivals:"Nneɛma foforo", advertise:"Bɔ dawuru", startSelling:"Fi ase tɔn",
    heroEyebrow:"WO GUADIBEA, WƆASIESIE NO FOFORO", heroLine1:"Nneɛma pa.", heroLine2:"Boɔ pa.", heroLine3:"Ɛha ara.",
    heroDescription:"Hwe nneɛma a wode di da biara, nneɛma foforo ne mpɔtam hɔ brand wɔ beae baako.", explore:"Hwe guadibea no", sellPrompt:"Wowɔ biribi a wobɛtɔn?",
    shopConfidence:"Tɔ nneɛma wɔ ahotoso mu", convenientCheckout:"Wo ne adetɔnfo kasa tẽẽ",
    categoryEyebrow:"HWE BIRIBI FOFORO A WOPƐ", shopCategory:"Tɔ nneɛma sɛnea wɔakuw wɔn", categoryDescription:"Nneɛma ahorow pii wɔ guadibea baako.", browseAll:"Hwe nneɛma nyinaa",
    productEyebrow:"WƆAPAW AMA WO", productHeading:"Hwe yiye", productDescription:"Hwe nneɛma a adetɔnfo wɔ wɔ guadibea yi so.", items:"nneɛma", sortBy:"Fa nhyehyɛe yi so", featured:"Wɔapaw", topRated:"Nneɛma a wɔkamfo kyerɛ", priceLow:"Boɔ: ketewa kɔ kɛse", priceHigh:"Boɔ: kɛse kɔ ketewa",
    loadingProducts:"Yɛreyi nneɛma a wɔtɔn no…", loadingProductsDescription:"Twɛn kakra bere a yɛrehwehwɛ nneɛma a adetɔnfo a wɔapene wɔn so tɔn.", catalogueUnavailable:"Nneɛma a wɔtɔn no nni hɔ seesei", catalogueUnavailableDescription:"Yentumi anyi nneɛma a wɔtɔn wɔ gua yi so. Sɔ bio.", retry:"Sɔ bio", emptyCatalogueTitle:"Wɔntɔn nneɛma biara ɛha seesei", emptyCatalogueDescription:"Seesei, nneɛma a adetɔnfo a wɔapene wɔn so tɔn no nni hɔ. San bɛhwɛ akyiri yi anaa fi ase tɔn wɔ Kejetia Online Mall.", noMatches:"Yɛnhuu nea wohwehwɛ no", tryAnother:"Sesa wo nhwehwɛmu anaa hwe akuw no nyinaa.", showAll:"Kyerɛ nneɛma nyinaa"
  },
  fr: {
    searchPlaceholder:"Rechercher des produits, marques et plus...", search:"Rechercher", account:"Compte", saved:"Favoris", bag:"Favoris", language:"Langue",
    shopByCategory:"Acheter par catégorie", todaysFinds:"Les trouvailles du jour", deals:"Offres et promotions", localSellers:"Commerçants locaux", newArrivals:"Nouveautés", advertise:"Publicité", startSelling:"Commencer à vendre",
    heroEyebrow:"VOTRE MARCHÉ, RÉINVENTÉ", heroLine1:"De belles trouvailles.", heroLine2:"De bons prix.", heroLine3:"Juste ici.",
    heroDescription:"Découvrez des essentiels du quotidien, de nouveaux coups de cœur et des marques locales au même endroit.", explore:"Explorer la marketplace", sellPrompt:"Quelque chose à vendre ?",
    shopConfidence:"Achetez en confiance", convenientCheckout:"Contacter directement le vendeur",
    categoryEyebrow:"TROUVEZ VOTRE PROCHAIN COUP DE CŒUR", shopCategory:"Acheter par catégorie", categoryDescription:"Un peu de tout, dans un seul marché.", browseAll:"Voir tous les produits",
    productEyebrow:"SÉLECTIONNÉ POUR VOUS", productHeading:"À découvrir de plus près", productDescription:"Découvrez les trouvailles des vendeurs de la marketplace.", items:"articles", sortBy:"Trier par", featured:"À la une", topRated:"Les mieux notés", priceLow:"Prix : croissant", priceHigh:"Prix : décroissant",
    loadingProducts:"Chargement des produits…", loadingProductsDescription:"Veuillez patienter pendant le chargement des annonces actives des vendeurs approuvés.", catalogueUnavailable:"Produits temporairement indisponibles", catalogueUnavailableDescription:"Nous ne pouvons pas charger le catalogue pour le moment. Veuillez réessayer.", retry:"Réessayer", emptyCatalogueTitle:"Aucun produit publié pour le moment", emptyCatalogueDescription:"Il n’y a actuellement aucune annonce active de vendeurs approuvés. Revenez bientôt ou commencez à vendre sur Kejetia Online Mall.", noMatches:"Aucun résultat pour le moment", tryAnother:"Essayez une autre recherche ou explorez toutes les catégories.", showAll:"Afficher tous les produits"
  }
};
Object.assign(translations.en, {"premiumBrandDeal":"PREMIUM BRAND DEAL","discoverMore":"Discover more","premiumPromotion":"PREMIUM PROMOTION","shopSmartSaveMore":"Shop Smart, Save More","welcomeDeals":"Welcome Deals","favouriteMarketplace":"Your favourite marketplace","greatProductsSpecialPrices":"Great products at special prices","shopNow":"Shop now","filterProducts":"Filter products","allCategoriesOption":"All categories","allBrands":"All brands","vendorType":"Vendor type","allBusinessTypes":"All business types","retail":"Retail","wholesale":"Wholesale","suppliers":"Suppliers","manufacturers":"Manufacturers","priceRange":"Price range (GH₵)","minimumPrice":"Minimum price in Ghana cedis","maximumPrice":"Maximum price in Ghana cedis","minimumRating":"Minimum rating","anyRating":"Any rating","stars4":"4 stars & up","stars3":"3 stars & up","stars2":"2 stars & up","availability":"Availability","allAvailability":"All availability","inStock":"In stock","soldOut":"Sold out","discountedOnly":"Discounted products only","sortProducts":"Sort products","applyFilters":"Apply filters","clearFilters":"Clear all filters","caughtUp":"You’re all caught up. New order, account and platform updates will appear here.","loadingNotifications":"Loading notifications…","loadOlder":"Load older notifications","savedItems":"Saved items","noSaved":"No saved items yet","tapHeart":"Tap the heart on a product to keep it here.","exploreProducts":"Explore products","continueShopping":"Continue shopping","welcome":"Welcome to Kejetia Online Mall","signInToAccess":"Sign in to access your personal account.","createAccount":"Create account","joinMarketplace":"Join Kejetia Online Mall","switchAccount":"Switch Account","buyerAccount":"Buyer Account","manageOrders":"Shop and manage your orders","vendorAccount":"Vendor Account","openWorkspace":"Open vendor workspace","businessAccount":"Business Account","createBusiness":"Create a Business Account","settingsPrivacy":"Settings & privacy","helpSupport":"Help and support","reportProblem":"Report a problem","accessibility":"Display & Accessibility","logOut":"Log out","privacy":"Privacy","terms":"Terms","advertising":"Advertising","adChoices":"Ad Choices","cookies":"Cookies","more":"More","premiumDeals":"Premium Brand Deals","premiumSubtitle":"Top brands, exclusive offers and limited-time deals on Kejetia Market.","advertiseBrand":"Advertise your brand","savingsTitle":"Big Savings on Top Brands","savingsSubtitle":"Shop quality products from trusted brands on Kejetia Market.","shopDeals":"Shop Deals Now","promotedProducts":"Promoted Products","discoverProducts":"Discover Products","sponsoredPlacement":"Sponsored placement","promotedWillAppear":"Promoted products will appear here","approvedPlacements":"Approved sponsored placements appear here. Browse the marketplace for current listings.","videoAds":"Video Ads","dedicatedVideo":"Dedicated video ads","approvedVideos":"Approved video campaigns will appear here, separately from image placements.","promoteVideo":"Promote with video","examplePlacement":"EXAMPLE PLACEMENT","fashionStyle":"Fashion for Every Style","topElectronics":"Top Electronics","homeBeauty":"Home & Beauty Essentials","advertiseHere":"Advertise here","preview":"Preview","heroDescription":"Discover everyday essentials, new favourites and local brands — all in one place.","shopConfidence":"Shop with confidence","checkout":"Convenient checkout","moreChoice":"More choice, one place","nearbyVendors":"From vendors near you","availableProducts":"Discover products available from marketplace vendors.","dealTag":"THE EVERYDAY EDIT","dealHeadline1":"Little upgrades.","dealHeadline2":"Lovely prices.","dealDescription":"Find something useful, beautiful or just a little unexpected.","shopTheEdit":"Shop the edit","goodThings":"GOOD THINGS","betterShopping":"A better way to shop","vendorTransparency":"Vendor and product transparency","deliveryOptions":"Delivery options","checkoutDetails":"Details at checkout","flexiblePayments":"Flexible payments","paymentOptions":"Payment options as available","hereToHelp":"Here to help","supportWhenNeeded":"Support when you need it","loadingMore":"Loading products…","loadMoreProducts":"Load more products","loadMoreResults":"Load more results","saveProduct":"Save product","removeSaved":"Remove from saved items","newListing":"New listing","verifiedBusiness":"Verified business","addToCart":"Add to cart","addAnother":"Add another","inCart":"in cart","closeProductDetails":"Close product details","viewPhoto":"View product photo","productPhoto":"Photo","upToFivePhotos":"Up to 5 product photos","listedOnKejetia":"Listed on Kejetia Online Mall","ratingsReviews":"Ratings & reviews","noReviews":"No customer reviews yet","readReviews":"Read reviews","productDescriptionMissing":"Product description has not been provided by the vendor yet. Contact the vendor for more product specifications before ordering.","chooseSize":"Choose size","chooseColour":"Choose colour","availabilityLabel":"Availability","outOfStockNow":"Currently out of stock","checkAvailability":"Check availability with vendor","condition":"Condition","vendorSpecified":"Vendor specified","sku":"SKU","notProvided":"Not provided","warranty":"Warranty","asStatedVendor":"As stated by vendor","delivery":"Delivery","deliveryCheckout":"Options and fees shown at checkout","chooseSizeFirst":"Choose a size first.","chooseColourFirst":"Choose a colour first.","outOfStock":"Out of stock","saveWishlist":"Save to wishlist","savedWishlist":"Saved to wishlist","customerFeedback":"CUSTOMER FEEDBACK","similarProducts":"Similar products","moreFinds":"More finds from across the marketplace.","customerCare":"Customer care","helpCentre":"Help centre","customerSupport":"Customer support","trackOrder":"Track an order","returnsRefunds":"Returns & refunds","getInTouch":"Get in touch","enquiries":"Enquiries","disputes":"Disputes","support":"Support","forBusiness":"For business","becomeVendor":"Become a vendor on Kejetia Online Mall","vendorGuide":"Vendor guide","vendorPolicies":"Vendor policies","legal":"Legal","privacyPolicy":"Privacy policy","cookiePreferences":"Cookie preferences","allPolicies":"All policies","socialMedia":"Social media","whatsappSupport":"WhatsApp Support","allRightsReserved":"All rights reserved.","legalPolicies":"Legal & policies","viewCart":"View cart","cart":"Cart","filters":"Filters","closeMessage":"Dismiss message","quickNavigation":"Quick navigation","currentSpecialOffers":"SPECIAL OFFERS","currentNewArrivals":"NEW ARRIVALS","currentSavings":"BIG SAVINGS ON TOP BRANDS","shopToday":"SHOP TODAY!","discoverKejetia":"Discover great finds at Kejetia Online Mall","vendorsAcrossGhana":"Shop from vendors across Ghana","promoteBusiness":"Promote your business on Kejetia Online Mall","openWorkspaceMenu":"Open workspace menu","closeWorkspaceMenu":"Close workspace menu","workspaceOverview":"Workspace overview","settingsSecurity":"Settings & security","trackMyOrders":"Track my orders","exploreMarketplace":"Explore marketplace","termsConditions":"Terms & conditions","scrollCategoriesBack":"Scroll categories backward","scrollCategoriesForward":"Scroll categories forward","priceMinShort":"Min","priceMaxShort":"Max","unread":"unread","savedCount":"saved","mainNavigation":"Main navigation","chooseLanguage":"Choose language","allCategories":"All Categories","allProducts":"All products","home":"Home","shop":"Shop","category":"Category","brand":"Brand","marketplace":"Marketplace","browseProducts":"Browse products","noSponsoredPromotions":"No sponsored promotions currently available","notifications":"Notifications","sponsored":"Sponsored","sponsoredPromotions":"Sponsored promotions","spotlight":"KEJETIA SPOTLIGHT","worthLook":"Worth a closer look","viewMore":"View more","viewProducts":"View products","viewProductDetails":"View details for","clearProductDetails":"Clear product details","knowWhatYouBuy":"Know what you’re buying","startSelling":"Start selling","openBusinessWorkspace":"Open business workspace","vendorStatus":"Vendor status","outOfFive":"out of 5","ratingsReviewsCount":"ratings/reviews","listingRatingsOnly":"This listing reports existing ratings, but written customer reviews are not currently available to display.","noPublishedReviews":"No customer reviews have been published for this product yet.","contactSellerHeading":"Contact seller to arrange purchase","contactSellerInstruction":"Confirm availability, product options, delivery and payment directly with the seller before you agree to buy.","callSeller":"Call seller","whatsappSeller":"WhatsApp seller","messageSeller":"Message seller"});
Object.assign(translations.tw, {"premiumBrandDeal":"BRAND AKƐSE HO DAWURUBƆ","discoverMore":"Hwe pii","premiumPromotion":"DAWURUBƆ TITIRIW","shopSmartSaveMore":"Tɔ wɔ nyansa mu, siesie sika pii","welcomeDeals":"Akwaaba mfaso","favouriteMarketplace":"Gua a w’ani gye ho","greatProductsSpecialPrices":"Nneɛma pa wɔ boɔ soronko mu","shopNow":"Tɔ seesei","filterProducts":"Paw nneɛma","allCategoriesOption":"Akuw nyinaa","allBrands":"Brand nyinaa","vendorType":"Adetɔnfoɔ su","allBusinessTypes":"Adwuma su nyinaa","retail":"Atɔnnee","wholesale":"Atɔn pii","suppliers":"Nneɛma a wɔde ma","manufacturers":"Nneɛma yɛfoɔ","priceRange":"Boɔ (GH₵)","minimumPrice":"Boɔ a ɛba fam wɔ Ghana sidi mu","maximumPrice":"Boɔ a ɛkorɔn wɔ Ghana sidi mu","minimumRating":"Nkyerɛkyerɛmu a ɛba fam","anyRating":"Nkyerɛkyerɛmu biara","stars4":"Nsoromma 4 anaa nea ɛboro so","stars3":"Nsoromma 3 anaa nea ɛboro so","stars2":"Nsoromma 2 anaa nea ɛboro so","availability":"Nea ɛwɔ hɔ","allAvailability":"Nea ɛwɔ hɔ nyinaa","inStock":"Ɛwɔ hɔ","soldOut":"Atɔn awie","discountedOnly":"Nneɛma a ne bo ate nko ara","sortProducts":"Hyehyɛ nneɛma","applyFilters":"Fa nea woapaw no di dwuma","clearFilters":"Pepa nea woapaw nyinaa","caughtUp":"Woawie amanneɛbɔ a ɛwɔ hɔ. Order ne account ho nsɛm foforo bɛda ha.","loadingNotifications":"Yɛrehwehwɛ amanneɛbɔ…","loadOlder":"Kyerɛ amanneɛbɔ dedaw","savedItems":"Nneɛma a woakora so","noSaved":"Wonnsiee nneɛma biara","tapHeart":"Mia koma no wɔ ade bi so na fa sie ha.","exploreProducts":"Hwe nneɛma","continueShopping":"Kɔ so tɔ nneɛma","welcome":"Akwaaba wɔ Kejetia Online Mall","signInToAccess":"Hyɛ mu na hwɛ w’ankasa account.","createAccount":"Bɔ account","joinMarketplace":"Bɛka Kejetia Online Mall ho","switchAccount":"Sesa account","buyerAccount":"Ɔtɔfoɔ account","manageOrders":"Tɔ nneɛma na hwɛ wo order","vendorAccount":"Adetɔnfoɔ account","openWorkspace":"Bue adetɔnfoɔ adwumayɛbea","businessAccount":"Adwuma account","createBusiness":"Bɔ adwuma account","settingsPrivacy":"Nhyehyɛe ne kokoamsɛm","helpSupport":"Mmoa ne wɔn a wɔboa","reportProblem":"Bɔ ɔhaw bi ho amanneɛ","accessibility":"Hwɛ ne sɛnea wobetumi de adi dwuma","logOut":"Fi mu","privacy":"Kokoamsɛm","terms":"Mmara","advertising":"Dawurubɔ","adChoices":"Dawurubɔ a wopaw","cookies":"Cookies","more":"Pii","premiumDeals":"Brand akɛse ho mfaso","premiumSubtitle":"Brand a agye din, mfaso soronko ne deal a bere sua wɔ Kejetia Market.","advertiseBrand":"Bɔ wo brand ho dawuru","savingsTitle":"Mfaso kɛse wɔ Brand Akɛse so","savingsSubtitle":"Tɔ nneɛma pa fi brand a wogye wɔn di wɔ Kejetia Market.","shopDeals":"Tɔ mfaso no seesei","promotedProducts":"Nneɛma a wɔahyɛ ho nkuran","discoverProducts":"Hwe nneɛma","sponsoredPlacement":"Dawurubɔ beae","promotedWillAppear":"Nneɛma a wɔahyɛ ho nkuran bɛda ha","approvedPlacements":"Dawurubɔ a wɔagye atom bɛda ha. Hwe gua no so nneɛma a ɛwɔ hɔ seesei.","videoAds":"Video dawurubɔ","dedicatedVideo":"Video dawurubɔ beae","approvedVideos":"Video dawurubɔ a wɔagye atom bɛda ha, a wɔayi afi mfonini dawurubɔ ho.","promoteVideo":"Fa video bɔ dawuru","examplePlacement":"BEA A WOBETUMI DE DAWURU","fashionStyle":"Ntade a ɛfata wo su","topElectronics":"Mfiri a ɛyɛ fɛ","homeBeauty":"Fie ne ahosiesie nneɛma","advertiseHere":"Bɔ dawuru ha","preview":"Hwɛ sɛnea ɛbɛyɛ","heroDescription":"Hwe da biara nneɛma, nea ɛyɛ foforo ne mpɔtam hɔ brand wɔ beae baako.","shopConfidence":"Tɔ wɔ ahotoso mu","checkout":"Tua ka wɔ ɔkwan a ɛyɛ mmerɛw so","moreChoice":"Nneɛma pii wɔ beae baako","nearbyVendors":"Fi adetɔnfoɔ a wɔbɛn wo","availableProducts":"Hwe nneɛma a adetɔnfoɔ wɔ wɔ gua yi so.","dealTag":"NNEƐMA A WƆAPAW AMA DA BIARA","dealHeadline1":"Nneɛma nketewa a ɛma wo ani gye.","dealHeadline2":"Boɔ a ɛyɛ fɛ.","dealDescription":"Hwe ade a ɛboa, ɛyɛ fɛ anaa ade foforo a w'ani bɛgye ho.","shopTheEdit":"Tɔ nneɛma a wɔapaw no","goodThings":"NNEƐMA PA","betterShopping":"Ɔkwan pa a wɔfa so tɔ nneɛma","vendorTransparency":"Adetɔnfoɔ ne nneɛma ho nsɛm pefee","deliveryOptions":"Akwan a wɔde nneɛma bɛba","checkoutDetails":"Hwɛ nsɛm no bere a worebɔ ka","flexiblePayments":"Akwan ahorow a wobɛtua ka","paymentOptions":"Akwan a ɛwɔ hɔ a wobɛtua ka","hereToHelp":"Yɛwɔ ha sɛ yɛbɛboa","supportWhenNeeded":"Mmoa bere a wuhia","loadingMore":"Yɛreyi nneɛma pii…","loadMoreProducts":"Kyerɛ nneɛma pii","loadMoreResults":"Kyerɛ nea wohwehwɛ no pii","saveProduct":"Fa ade yi sie","removeSaved":"Yi fi nneɛma a woakora so mu","newListing":"Ade foforo","verifiedBusiness":"Adwuma a wɔadi ho adanse","addToCart":"Fa gu kɛntɛn mu","addAnother":"Fa foforo ka ho","inCart":"wɔ kɛntɛn mu","closeProductDetails":"To ade no ho nsɛm mu","viewPhoto":"Hwɛ ade mfonini","productPhoto":"Mfonini","upToFivePhotos":"Wobetumi de mfonini 5 aka ho","listedOnKejetia":"Wɔtɔn no wɔ Kejetia Online Mall","ratingsReviews":"Nkyerɛkyerɛmu ne nsɛm a adetɔfo aka","noReviews":"Adetɔfo nnya nkaeɛ biara","readReviews":"Kenkan nsɛm a wɔaka","productDescriptionMissing":"Adetɔnfoɔ mmaa ade yi ho nsɛm. Bisa adetɔnfoɔ na woanya nneɛma ho nsɛm foforo ansa na woatɔ.","chooseSize":"Paw kɛse","chooseColour":"Paw kɔla","availabilityLabel":"Nea ɛwɔ hɔ","outOfStockNow":"Ɛnni hɔ seesei","checkAvailability":"Bisa adetɔnfoɔ sɛ ɛwɔ hɔ anaa","condition":"Tebea","vendorSpecified":"Adetɔnfoɔ na ɔkyerɛɛ","sku":"SKU","notProvided":"Wɔamfa amma","warranty":"Ahyɛde a ɛbɔ nneɛma ho ban","asStatedVendor":"Sɛnea adetɔnfoɔ aka","delivery":"Nneɛma a wɔde ba","deliveryCheckout":"Akwan ne ka bɛda adi bere a worebɔ ka","chooseSizeFirst":"Di kan paw kɛse bi.","chooseColourFirst":"Di kan paw kɔla bi.","outOfStock":"Ɛnni hɔ","saveWishlist":"Fa gu nneɛma a wopɛ mu","savedWishlist":"Wɔde akora nneɛma a wopɛ mu","customerFeedback":"ADETƆFO NSƐM","similarProducts":"Nneɛma a ɛte sɛ eyi","moreFinds":"Hwe nneɛma foforo wɔ gua no mu.","customerCare":"Adetɔfoɔ mmoa","helpCentre":"Mmoa beae","customerSupport":"Adetɔfoɔ mmoa","trackOrder":"Hwɛ wo order kwan","returnsRefunds":"San de ade kɔ na nya sika","getInTouch":"Wo ne yɛn nkasa","enquiries":"Nsɛm a wobisa","disputes":"Akasakasa","support":"Mmoa","forBusiness":"Ma nnwuma","becomeVendor":"Bɛyɛ adetɔnfoɔ wɔ Kejetia Online Mall","vendorGuide":"Adetɔnfoɔ akwankyerɛ","vendorPolicies":"Adetɔnfoɔ mmara","legal":"Mmara","privacyPolicy":"Kokoamsɛm ho nhyehyɛe","cookiePreferences":"Cookie nhyehyɛe","allPolicies":"Mmara nyinaa","socialMedia":"Nkitahodi sohyɛl media","whatsappSupport":"WhatsApp mmoa","allRightsReserved":"Wɔakora hokwan nyinaa so.","legalPolicies":"Mmara ne nhyehyɛe","viewCart":"Hwɛ kɛntɛn","cart":"Kɛntɛn","filters":"Nneɛma a wobɛpaw","closeMessage":"Pepa nkra no","quickNavigation":"Nkwantin ntɛm","currentSpecialOffers":"MFASO SORONKO","currentNewArrivals":"NNEƐMA FOFORO","currentSavings":"MFASO KƐSE WƆ BRAND AKƐSE SO","shopToday":"TƆ NNEƐMA NNƐ!","discoverKejetia":"Hwe nneɛma pa wɔ Kejetia Online Mall","vendorsAcrossGhana":"Tɔ fi adetɔnfoɔ a wɔwɔ Ghana nyinaa","promoteBusiness":"Bɔ wo adwuma ho dawuru wɔ Kejetia Online Mall","openWorkspaceMenu":"Bue workspace menu","closeWorkspaceMenu":"To workspace menu mu","workspaceOverview":"Workspace ho nsɛm","settingsSecurity":"Nhyehyɛe ne ahobammɔ","trackMyOrders":"Hwɛ me order","exploreMarketplace":"Hwe gua no","termsConditions":"Mmara ne nhyehyɛe","scrollCategoriesBack":"Fa akuw no kɔ n'akyiri","scrollCategoriesForward":"Fa akuw no kɔ anim","priceMinShort":"Boɔ a ɛba fam","priceMaxShort":"Boɔ a ɛkorɔn","unread":"a wɔnnkenkan","savedCount":"wɔakora so","mainNavigation":"Nkwantin ahorow titiriw","chooseLanguage":"Paw kasa","allCategories":"Akuw nyinaa","allProducts":"Nneɛma nyinaa","home":"Fie","shop":"Tɔ nneɛma","category":"Kuw","brand":"Brand","marketplace":"Guadibea","browseProducts":"Hwe nneɛma","noSponsoredPromotions":"Dawurubɔ a wɔatua ho ka nni hɔ seesei","notifications":"Amanneɛbɔ","sponsored":"Wɔatua ho ka","sponsoredPromotions":"Dawurubɔ a wɔatua ho ka","spotlight":"KEJETIA NNEƐMA A ƐDA NSOW","worthLook":"Hwe yiye","viewMore":"Hwe pii","viewProducts":"Hwe nneɛma","viewProductDetails":"Hwɛ ade yi ho nsɛm","clearProductDetails":"Ade ho nsɛm pefee","knowWhatYouBuy":"Hu nea worebɔ ka ama","startSelling":"Fi ase tɔn","openBusinessWorkspace":"Bue adwuma adwumayɛbea","vendorStatus":"Adetɔnfoɔ tebea","outOfFive":"wɔ 5 mu","ratingsReviewsCount":"nkyerɛkyerɛmu/nsɛm","listingRatingsOnly":"Nkyerɛkyerɛmu wɔ ade yi ho, nanso adetɔfo nsɛm a wɔakyerɛw nni hɔ seesei.","noPublishedReviews":"Wɔmmaa adetɔfo nsɛm biara ho kwan sɛ wɔbɛda no adi wɔ ade yi ho.","contactSellerHeading":"Wo ne adetɔnfoɔ kasa fa adetɔ ho","contactSellerInstruction":"Di kan hwɛ sɛ ade no wɔ hɔ, paw ade no su, na wo ne adetɔnfoɔ nyɛ nhyehyɛe wɔ sika tua ne sɛnea wobɛfa ade no.","callSeller":"Frɛ adetɔnfoɔ","whatsappSeller":"WhatsApp adetɔnfoɔ","messageSeller":"Kɔma adetɔnfoɔ nkra"});
Object.assign(translations.fr, {"premiumBrandDeal":"PUBLICITÉ DE GRANDE MARQUE","discoverMore":"Découvrir davantage","premiumPromotion":"PROMOTION PREMIUM","shopSmartSaveMore":"Achetez malin, économisez plus","welcomeDeals":"Offres de bienvenue","favouriteMarketplace":"Votre marketplace préférée","greatProductsSpecialPrices":"De bons produits à prix spéciaux","shopNow":"Acheter maintenant","filterProducts":"Filtrer les produits","allCategoriesOption":"Toutes les catégories","allBrands":"Toutes les marques","vendorType":"Type de vendeur","allBusinessTypes":"Tous les types d’activité","retail":"Détail","wholesale":"Vente en gros","suppliers":"Fournisseurs","manufacturers":"Fabricants","priceRange":"Fourchette de prix (GH₵)","minimumPrice":"Prix minimum en cedis ghanéens","maximumPrice":"Prix maximum en cedis ghanéens","minimumRating":"Note minimale","anyRating":"Toutes les notes","stars4":"4 étoiles et plus","stars3":"3 étoiles et plus","stars2":"2 étoiles et plus","availability":"Disponibilité","allAvailability":"Toutes les disponibilités","inStock":"En stock","soldOut":"Épuisé","discountedOnly":"Produits remisés uniquement","sortProducts":"Trier les produits","applyFilters":"Appliquer les filtres","clearFilters":"Effacer tous les filtres","caughtUp":"Vous êtes à jour. Les nouvelles commandes et actualités du compte apparaîtront ici.","loadingNotifications":"Chargement des notifications…","loadOlder":"Charger les anciennes notifications","savedItems":"Articles enregistrés","noSaved":"Aucun article enregistré","tapHeart":"Touchez le cœur d’un produit pour l’enregistrer ici.","exploreProducts":"Découvrir les produits","continueShopping":"Continuer les achats","welcome":"Bienvenue sur Kejetia Online Mall","signInToAccess":"Connectez-vous pour accéder à votre compte personnel.","createAccount":"Créer un compte","joinMarketplace":"Rejoindre Kejetia Online Mall","switchAccount":"Changer de compte","buyerAccount":"Compte acheteur","manageOrders":"Acheter et gérer vos commandes","vendorAccount":"Compte vendeur","openWorkspace":"Ouvrir l’espace vendeur","businessAccount":"Compte entreprise","createBusiness":"Créer un compte entreprise","settingsPrivacy":"Paramètres et confidentialité","helpSupport":"Aide et assistance","reportProblem":"Signaler un problème","accessibility":"Affichage et accessibilité","logOut":"Se déconnecter","privacy":"Confidentialité","terms":"Conditions","advertising":"Publicité","adChoices":"Préférences publicitaires","cookies":"Cookies","more":"Plus","premiumDeals":"Offres des grandes marques","premiumSubtitle":"Grandes marques, offres exclusives et promotions à durée limitée sur Kejetia Market.","advertiseBrand":"Faites la publicité de votre marque","savingsTitle":"De grandes économies sur les grandes marques","savingsSubtitle":"Achetez des produits de qualité de marques fiables sur Kejetia Market.","shopDeals":"Découvrir les offres","promotedProducts":"Produits mis en avant","discoverProducts":"Découvrir les produits","sponsoredPlacement":"Emplacement sponsorisé","promotedWillAppear":"Les produits mis en avant apparaîtront ici","approvedPlacements":"Les annonces sponsorisées approuvées apparaîtront ici. Parcourez les produits actuellement disponibles.","videoAds":"Publicités vidéo","dedicatedVideo":"Publicités vidéo dédiées","approvedVideos":"Les campagnes vidéo approuvées apparaîtront ici, séparément des annonces illustrées.","promoteVideo":"Faites la promotion par vidéo","examplePlacement":"EXEMPLE D’EMPLACEMENT","fashionStyle":"La mode pour tous les styles","topElectronics":"Électronique de qualité","homeBeauty":"Maison et beauté","advertiseHere":"Annoncez ici","preview":"Aperçu","heroDescription":"Découvrez les essentiels du quotidien, de nouveaux coups de cœur et des marques locales au même endroit.","shopConfidence":"Achetez en confiance","checkout":"Paiement pratique","moreChoice":"Plus de choix, au même endroit","nearbyVendors":"Des vendeurs près de chez vous","availableProducts":"Découvrez les produits disponibles auprès des vendeurs de la marketplace.","dealTag":"LA SÉLECTION DU QUOTIDIEN","dealHeadline1":"De petites nouveautés.","dealHeadline2":"De jolis prix.","dealDescription":"Trouvez un article utile, beau ou simplement inattendu.","shopTheEdit":"Découvrir la sélection","goodThings":"DE BONNES CHOSES","betterShopping":"Une meilleure façon d’acheter","vendorTransparency":"Transparence des vendeurs et des produits","deliveryOptions":"Options de livraison","checkoutDetails":"Détails au paiement","flexiblePayments":"Paiements flexibles","paymentOptions":"Options de paiement disponibles","hereToHelp":"Nous sommes là pour vous aider","supportWhenNeeded":"De l’aide quand vous en avez besoin","loadingMore":"Chargement des produits…","loadMoreProducts":"Charger plus de produits","loadMoreResults":"Charger plus de résultats","saveProduct":"Enregistrer le produit","removeSaved":"Retirer des articles enregistrés","newListing":"Nouvelle annonce","verifiedBusiness":"Entreprise vérifiée","addToCart":"Ajouter au panier","addAnother":"Ajouter un autre","inCart":"dans le panier","closeProductDetails":"Fermer les détails du produit","viewPhoto":"Voir la photo du produit","productPhoto":"Photo","upToFivePhotos":"Jusqu’à 5 photos du produit","listedOnKejetia":"En vente sur Kejetia Online Mall","ratingsReviews":"Notes et avis","noReviews":"Aucun avis client pour le moment","readReviews":"Lire les avis","productDescriptionMissing":"Le vendeur n’a pas encore fourni de description. Contactez-le pour obtenir plus de détails sur le produit avant de commander.","chooseSize":"Choisir la taille","chooseColour":"Choisir la couleur","availabilityLabel":"Disponibilité","outOfStockNow":"Actuellement indisponible","checkAvailability":"Vérifier la disponibilité auprès du vendeur","condition":"État","vendorSpecified":"Indiqué par le vendeur","sku":"SKU","notProvided":"Non renseigné","warranty":"Garantie","asStatedVendor":"Selon les informations du vendeur","delivery":"Livraison","deliveryCheckout":"Les options et frais sont affichés au paiement","chooseSizeFirst":"Veuillez d’abord choisir une taille.","chooseColourFirst":"Veuillez d’abord choisir une couleur.","outOfStock":"Indisponible","saveWishlist":"Enregistrer dans les favoris","savedWishlist":"Enregistré dans les favoris","customerFeedback":"AVIS CLIENTS","similarProducts":"Produits similaires","moreFinds":"D’autres trouvailles sur la marketplace.","customerCare":"Service client","helpCentre":"Centre d’aide","customerSupport":"Assistance client","trackOrder":"Suivre une commande","returnsRefunds":"Retours et remboursements","getInTouch":"Nous contacter","enquiries":"Renseignements","disputes":"Litiges","support":"Assistance","forBusiness":"Pour les entreprises","becomeVendor":"Devenir vendeur sur Kejetia Online Mall","vendorGuide":"Guide du vendeur","vendorPolicies":"Politiques des vendeurs","legal":"Mentions légales","privacyPolicy":"Politique de confidentialité","cookiePreferences":"Préférences des cookies","allPolicies":"Toutes les politiques","socialMedia":"Réseaux sociaux","whatsappSupport":"Assistance WhatsApp","allRightsReserved":"Tous droits réservés.","legalPolicies":"Mentions légales et politiques","viewCart":"Voir le panier","cart":"Panier","filters":"Filtres","closeMessage":"Fermer le message","quickNavigation":"Navigation rapide","currentSpecialOffers":"OFFRES SPÉCIALES","currentNewArrivals":"NOUVEAUTÉS","currentSavings":"GRANDES ÉCONOMIES SUR LES GRANDES MARQUES","shopToday":"ACHETEZ AUJOURD’HUI !","discoverKejetia":"Découvrez de belles trouvailles sur Kejetia Online Mall","vendorsAcrossGhana":"Achetez auprès de vendeurs dans tout le Ghana","promoteBusiness":"Faites connaître votre entreprise sur Kejetia Online Mall","openWorkspaceMenu":"Ouvrir le menu de l’espace de travail","closeWorkspaceMenu":"Fermer le menu de l’espace de travail","workspaceOverview":"Vue d’ensemble de l’espace","settingsSecurity":"Paramètres et sécurité","trackMyOrders":"Suivre mes commandes","exploreMarketplace":"Explorer la marketplace","termsConditions":"Conditions générales","scrollCategoriesBack":"Faire défiler les catégories vers l’arrière","scrollCategoriesForward":"Faire défiler les catégories vers l’avant","priceMinShort":"Min","priceMaxShort":"Max","unread":"non lus","savedCount":"enregistrés","mainNavigation":"Navigation principale","chooseLanguage":"Choisir la langue","allCategories":"Toutes les catégories","allProducts":"Tous les produits","home":"Accueil","shop":"Boutique","category":"Catégorie","brand":"Marque","marketplace":"Marketplace","browseProducts":"Parcourir les produits","noSponsoredPromotions":"Aucune promotion sponsorisée n’est disponible pour le moment","notifications":"Notifications","sponsored":"Sponsorisé","sponsoredPromotions":"Promotions sponsorisées","spotlight":"SÉLECTION KEJETIA","worthLook":"À découvrir de plus près","viewMore":"Voir plus","viewProducts":"Voir les produits","viewProductDetails":"Voir les détails du produit","clearProductDetails":"Des détails clairs sur le produit","knowWhatYouBuy":"Sachez ce que vous achetez","startSelling":"Commencer à vendre","openBusinessWorkspace":"Ouvrir l’espace entreprise","vendorStatus":"Statut du vendeur","outOfFive":"sur 5","ratingsReviewsCount":"notes/avis","listingRatingsOnly":"Cette annonce comporte des notes, mais les avis écrits ne sont pas disponibles à l’affichage pour le moment.","noPublishedReviews":"Aucun avis client n’a encore été publié pour ce produit.","contactSellerHeading":"Contacter le vendeur pour organiser l’achat","contactSellerInstruction":"Confirmez la disponibilité, les options du produit, la livraison et le paiement directement avec le vendeur avant d’acheter.","callSeller":"Appeler le vendeur","whatsappSeller":"Contacter sur WhatsApp","messageSeller":"Envoyer un message"});

const categoryTranslations: Record<Language, Record<string, string>> = {
  en: {},
  tw: {
    "Phones & tablets":"Telefon ne tablyɛt", Fashion:"Ntade ne ahosiesie", "Home & living":"Fie nneɛma", Computing:"Kɔmputa", Beauty:"Ahosiesie", Groceries:"Nnuan ne nneɛma a wɔtɔ daa", Appliances:"Fie mfiri", "Sports & outdoors":"Agodie ne abɔnten", "Baby & kids":"Mmɔfra ne nkokoaa", Automotive:"Kar ne akwantuo", "Books & stationery":"Nwoma ne kyerɛwdeɛ", "Health & wellness":"Apɔwmuden", "Pet supplies":"Mmoa a wɔyɛ fie", "Office supplies":"Adwumayɛbea nneɛma", "Jewelry & watches":"Ahosiesie ne dɔn", Furniture:"Fie dan nneɛma", "Garden & outdoors":"Turo ne abɔnten", "Food & drinks":"Nnuan ne anonne"
  },
  fr: {
    "Phones & tablets":"Téléphones et tablettes", Fashion:"Mode", "Home & living":"Maison et décoration", Computing:"Informatique", Beauty:"Beauté", Groceries:"Épicerie", Appliances:"Électroménager", "Sports & outdoors":"Sport et plein air", "Baby & kids":"Bébés et enfants", Automotive:"Automobile", "Books & stationery":"Livres et papeterie", "Health & wellness":"Santé et bien-être", "Pet supplies":"Articles pour animaux", "Office supplies":"Fournitures de bureau", "Jewelry & watches":"Bijoux et montres", Furniture:"Mobilier", "Garden & outdoors":"Jardin et plein air", "Food & drinks":"Aliments et boissons"
  }
};

type SellerBusinessType = "retail" | "wholesale" | "suppliers" | "manufacturers";
const businessTypeLabels: Record<SellerBusinessType, string> = { retail: "Retail", wholesale: "Wholesale", suppliers: "Suppliers", manufacturers: "Manufacturers" };
type MarketplacePromotion = { type?: string; status?: string; startsAt?: string | Date | null; endsAt?: string | Date | null };
type MarketplaceProduct = Product & { brand?: string; businessType?: string; stock?: number; storeName?: string; description?: string; discountPercent?: number; promotion?: MarketplacePromotion; sellerBusinessVerified?: boolean; createdAt?: string; featured?: boolean };

type ProductPricing = { price: number; listPrice: number; discountPercent: number; hasDiscount: boolean };



const seasonalFeaturedKeys = new Set<string>(["black-friday", "akwaaba", "christmas", "eid", "akwasidae", "lucky-day-sales", "bronya-akyedee", "otekokooso", "opemsuo"]);

const activePromotionLabel = (promotion?: MarketplacePromotion): string | null => {
  if (!promotion?.type || (promotion.status && promotion.status !== "active")) return null;
  const now = Date.now();
  const startsAt = promotion.startsAt ? new Date(promotion.startsAt).getTime() : null;
  const endsAt = promotion.endsAt ? new Date(promotion.endsAt).getTime() : null;
  // A promotion without both valid dates must not remain visible indefinitely.
  if (startsAt === null || endsAt === null) return null;
  if (!Number.isFinite(startsAt) || startsAt > now) return null;
  if (!Number.isFinite(endsAt) || endsAt <= now) return null;
  return getPromotionLabel(promotion.type);
};

const productPricing = (product: MarketplaceProduct): ProductPricing => {
  // The catalogue API supplies the canonical effective price after seller
  // discounts and active promotions. Never apply the discount again in the UI.
  const price = Number.isFinite(product.price) ? Math.max(0, product.price) : 0;
  const previousPrice = typeof product.previousPrice === "number" && Number.isFinite(product.previousPrice) && product.previousPrice > price
    ? product.previousPrice
    : price;
  const discountPercent = previousPrice > price ? Math.round((1 - price / previousPrice) * 10000) / 100 : 0;
  return { price, listPrice: previousPrice, discountPercent, hasDiscount: discountPercent > 0 };
};


type CatalogueApiPayload = { items?: unknown; brands?: unknown; pagination?: { hasMore?: unknown; nextOffset?: unknown; total?: unknown } };

type CatalogueQueryFilters = { brand?: string; minPrice?: string; maxPrice?: string; minRating?: string; stockStatus?: string; dealsOnly?: boolean; sort?: string };

function mapCatalogueItems(rawItems: unknown): MarketplaceProduct[] {
  if (!Array.isArray(rawItems)) return [];
  const validItems = rawItems.filter((candidate): candidate is Record<string, unknown> => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;
    const item = candidate as Record<string, unknown>;
    return typeof item._id === "string" && typeof item.name === "string" &&
      item.name.trim().length > 0 && typeof item.price === "number" && Number.isFinite(item.price);
  });
  return validItems.map((item) => {
    const images = Array.isArray(item.images) ? item.images.filter((v): v is string => typeof v === "string" && v.trim().length > 0).slice(0, 5) : [];
    const category = typeof item.category === "string" && item.category.trim() ? item.category.trim() : "General";
    const sellerName = typeof item.sellerName === "string" && item.sellerName.trim()
      ? item.sellerName.trim() : typeof item.seller === "string" && item.seller.trim() ? item.seller.trim() : "Marketplace vendor";
    const storeName = typeof item.sellerStoreName === "string" ? item.sellerStoreName.trim() : "";
    const businessType = typeof item.sellerBusinessType === "string" ? item.sellerBusinessType.trim() : "";
    const brand = typeof item.brand === "string" ? item.brand.trim() : "";
    const image = typeof item.image === "string" && item.image.trim() ? item.image.trim() : images[0] || "/assets/product-image-placeholder.svg";
    return {
      id: item._id as string, name: (item.name as string).trim(), category, price: item.price as number,
      featured: item.featured === true,
      rating: typeof item.rating === "number" && Number.isFinite(item.rating) ? item.rating : 0,
      reviews: typeof item.reviews === "number" && Number.isFinite(item.reviews) ? item.reviews : 0,
      image, seller: sellerName, storeName, sellerBusinessVerified: item.sellerBusinessVerified === true,
      businessType, badge: typeof item.badge === "string" ? item.badge : undefined,
      previousPrice: typeof item.previousPrice === "number" && Number.isFinite(item.previousPrice) ? item.previousPrice : undefined,
      discountPercent: typeof item.discountPercent === "number" && Number.isFinite(item.discountPercent) ? item.discountPercent : undefined,
      promotion: item.promotion && typeof item.promotion === "object" ? item.promotion as MarketplacePromotion : undefined,
      images: images.length ? images : undefined,
      description: typeof item.description === "string" ? item.description : undefined,
      sizes: Array.isArray(item.sizes) ? item.sizes.filter((v): v is string => typeof v === "string").slice(0, 40) : undefined,
      colors: Array.isArray(item.colors) ? item.colors.filter((v): v is string => typeof v === "string").slice(0, 40) : undefined,
      options: item.options && typeof item.options === "object" && !Array.isArray(item.options) ? item.options as Record<string, string[]> : undefined,
      stock: typeof item.stock === "number" && Number.isFinite(item.stock) ? item.stock : undefined,
      brand,
      warranty: typeof item.warranty === "string" ? item.warranty : undefined,
      shippingInfo: typeof item.shippingInfo === "string" ? item.shippingInfo : undefined,
      condition: typeof item.condition === "string" ? item.condition : undefined,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : typeof item.publishedAt === "string" ? item.publishedAt : undefined,
      promoVideoUrl: typeof item.promoVideoUrl === "string" ? item.promoVideoUrl : typeof item.videoUrl === "string" ? item.videoUrl : undefined
    };
  });
}

function buildCatalogueQuery(searchValue: string, category: string, businessType: string, filters: CatalogueQueryFilters = {}): string {
  const params = new URLSearchParams();
  params.set("limit", "24");
  const query = searchValue.trim().slice(0, 100);
  if (query) params.set("q", query);
  if (category && category !== "All") params.set("category", category);
  if (businessType) params.set("businessType", businessType);
  const brand = filters.brand?.trim().slice(0, 80);
  if (brand) params.set("brand", brand);
  const minPrice = filters.minPrice?.trim();
  const maxPrice = filters.maxPrice?.trim();
  const minRating = filters.minRating?.trim();
  if (minPrice) params.set("minPrice", minPrice);
  if (maxPrice) params.set("maxPrice", maxPrice);
  if (minRating) params.set("minRating", minRating);
  if (filters.stockStatus) params.set("stockStatus", filters.stockStatus);
  if (filters.dealsOnly) params.set("dealsOnly", "true");
  params.set("sort", filters.sort || "featured");
  return params.toString();
}

const ghanaCedis = (value: number) =>
  new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS", maximumFractionDigits: 2 }).format(value);

function shouldAskAssistant(query: string, language: Language): boolean {
  const value = query.trim().toLocaleLowerCase();
  if (!value) return false;
  if (/[?？]/.test(value)) return true;
  const languagePatterns: Record<Language, RegExp> = {
    en: /(?:\b(?:how|what|where|when|which|who|why|can you|could you|would you|help me|recommend|suggest|compare|explain|find me|do you have|is there|are there)\b)/i,
    fr: /(?:\b(?:comment|combien|pourquoi|où|quand|quel|quelle|quels|quelles|aidez-moi|je cherche|recommandez|comparez|expliquez|avez-vous|est-ce que)\b)/i,
    tw: /(?:ɛhe|deɛn|dɛn|sɛn|mɛtumi|wobɛtumi|boa me|me pɛ sɛ|wo wɔ|wɔ he|yɛ sɛn|ɛyɛ sɛn)/i
  };
  return languagePatterns[language].test(value);
}

type AssistantMessage = { role: "user" | "assistant"; text: string };

// Keep the number of replaceable homepage promotion slots consistent across all carousels.
const HOMEPAGE_PROMOTION_SLOT_COUNT = 20;

// Build responsive source-CDN candidates for the homepage hero. The Unsplash URLs
// already point at a public image CDN, so let the browser choose the smallest
// suitable crop instead of downloading the 1200px source on narrow screens.
function getResponsiveHeroImageSrcSet(src: string): string | undefined {
  if (!src.startsWith("https://images.unsplash.com/")) return undefined;

  const original = new URL(src);
  const originalWidth = Number(original.searchParams.get("w")) || 1200;
  const originalHeight = Number(original.searchParams.get("h")) || 760;
  return [480, 768, 1200].map((width) => {
    const candidate = new URL(original);
    candidate.searchParams.set("w", String(width));
    candidate.searchParams.set("h", String(Math.round(width * originalHeight / originalWidth)));
    candidate.searchParams.set("q", "75");
    candidate.searchParams.set("auto", "format");
    candidate.searchParams.set("fit", "crop");
    return `${candidate.toString()} ${width}w`;
  }).join(", ");
}

// The hero advances one card at a time: the right card becomes the next left card,
// and the next item enters on the right. One shared indicator row controls the sequence.
const HOME_HERO_SLIDES = [
  { eyebrow: "SHOP SMART, SAVE MORE", title: "Shop the Best Deals Across Ghana", copy: "Thousands of products from trusted sellers, all in one place.", cta: "Shop Now", href: "#products", image: "https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=1200&h=760&q=85", theme: "warm" },
  { eyebrow: "FRESH FINDS", title: "New Arrivals Just for You", copy: "Discover the latest products from sellers across Ghana.", cta: "Explore Now", href: "#products", image: "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&h=760&q=85", theme: "orange" },
  { eyebrow: "TECH & EVERYDAY ESSENTIALS", title: "Find Your Next Favourite", copy: "Explore electronics, home essentials and more from local sellers.", cta: "Browse Finds", href: "#products", image: "/assets/product-image-placeholder.svg", theme: "warm" },
  { eyebrow: "STYLE YOUR WAY", title: "Fresh Looks, Great Finds", copy: "Discover fashion and accessories for every day.", cta: "Explore Fashion", href: "#products", image: "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=1200&h=760&q=85", theme: "orange" },
  { eyebrow: "MADE FOR YOUR HOME", title: "Make More of Your Space", copy: "Find useful pieces for every room and every budget.", cta: "Shop Home", href: "#products", image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=1200&h=760&q=85", theme: "warm" },
  { eyebrow: "GREAT FINDS DAILY", title: "Good Deals Are Here", copy: "Browse standout picks from independent Ghanaian sellers.", cta: "See Deals", href: "#products", image: "https://images.unsplash.com/photo-1607082349566-187342175e2f?auto=format&fit=crop&w=1200&h=760&q=85", theme: "orange" },
  { eyebrow: "SHOP LOCAL", title: "Discover Ghanaian Sellers", copy: "Shop products from businesses and vendors across Ghana.", cta: "Explore Marketplace", href: "#products", image: "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1200&h=760&q=85", theme: "warm" },
  { eyebrow: "EVERYDAY ESSENTIALS", title: "Your Next Find Is Waiting", copy: "A simpler way to discover products you will love.", cta: "Start Exploring", href: "#products", image: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=1200&h=760&q=85", theme: "orange" },
  { eyebrow: "GREAT VALUE, EVERY DAY", title: "Make Every Cedi Count", copy: "Compare finds and discover value from trusted marketplace sellers.", cta: "Shop Value Finds", href: "#products", image: "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?auto=format&fit=crop&w=1200&h=760&q=85", theme: "warm" },
  { eyebrow: "WELCOME TO KEJETIA", title: "Shopping Starts Here", copy: "Discover products, contact sellers and arrange your purchase.", cta: "Discover More", href: "#products", image: "https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=1200&h=760&q=85", theme: "orange" },
  { eyebrow: "EVERYTHING IN ONE PLACE", title: "Everything You Need, in One Mall", copy: "Explore a wide range of finds from businesses and vendors in one convenient marketplace.", cta: "Explore the Mall", href: "#products", image: "https://images.unsplash.com/photo-1607082349566-187342175e2f?auto=format&fit=crop&w=1200&h=760&q=85", theme: "charcoal" },
  { eyebrow: "GROW YOUR BUSINESS", title: "Grow Your Business Online", copy: "Put your business in front of more shoppers with a vendor store on Kejetia.", cta: "Become a Vendor", href: "/seller/onboarding", image: "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1200&h=760&q=85", theme: "white" },
  { eyebrow: "FRESH FINDS FOR YOU", title: "Discover Your Next Favourite", copy: "Browse fashion, electronics, home essentials and more from marketplace vendors.", cta: "Explore Categories", href: "#categories", image: "https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=1200&h=760&q=85", theme: "orange" },
  { eyebrow: "SHOP WITH CONFIDENCE", title: "Find More. Compare More.", copy: "Explore your options, ask vendors questions and arrange purchases directly.", cta: "Explore Products", href: "#products", image: "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?auto=format&fit=crop&w=1200&h=760&q=85", theme: "charcoal" },
  { eyebrow: "YOUR BUSINESS BELONGS HERE", title: "Your Shop Deserves to Be Seen", copy: "Create your vendor presence and showcase your approved listings to shoppers.", cta: "Open a Vendor Store", href: "/seller/onboarding", image: "https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=1200&h=760&q=85", theme: "white" }

] as const;

const MEGA_MENU_SUBCATEGORY_LABELS: Record<string, string[]> = {
  Featured: [
    "Women's Jewelry", "Home Decor Products", "Seasonal Decor", "Women's Dresses", "Cases, Holsters & Sleeves",
    "Women's Coats & Jackets", "Women's Sweaters", "Men's Activewear", "Women's T-Shirts", "Headphones & Earbuds",
    "Men's Jackets & Coats", "Women's Two-Piece Sets", "Baby Sets", "Kitchen Utensils & Supplies", "Sports & Outdoor Accessories"
  ],
  "Phones & tablets": ["Smartphones", "Tablets", "Phone Accessories", "Chargers & Cables", "Cases & Covers", "Earbuds & Headphones", "Smartwatches", "Power Banks", "Screen Protectors", "Mobile Accessories"],
  Fashion: ["Women's Clothing", "Men's Clothing", "Dresses & Jumpsuits", "Shoes & Sneakers", "Bags & Handbags", "Jewelry & Accessories", "Coats & Jackets", "Sweaters & Knitwear", "Activewear", "Kids' Fashion"],
  "Home & living": ["Home Decor Products", "Furniture", "Seasonal Decor", "Kitchen Utensils & Supplies", "Bedding & Bath", "Lighting", "Storage & Organization", "Rugs & Curtains", "Cleaning Essentials", "Outdoor Living"],
  Computing: ["Laptops", "Desktop Computers", "Monitors", "Keyboards & Mice", "Printers & Scanners", "Storage Devices", "Networking", "Computer Accessories", "Cables & Adapters", "Office Essentials"],
  Beauty: ["Skincare", "Makeup", "Hair Care", "Fragrances", "Bath & Body", "Beauty Tools", "Nail Care", "Men's Grooming", "Natural Beauty", "Personal Care"],
  Groceries: ["Fresh Produce", "Pantry Staples", "Snacks & Sweets", "Drinks & Beverages", "Cooking Ingredients", "Breakfast Foods", "Household Essentials", "Health Foods", "Frozen Foods", "Local Food Favourites"],
  Appliances: ["Kitchen Appliances", "Refrigerators", "Blenders & Mixers", "Fans & Cooling", "Laundry Appliances", "Vacuum Cleaners", "Microwaves", "Small Appliances", "Water Dispensers", "Appliance Accessories"],
  "Sports & outdoors": ["Sportswear", "Running Shoes", "Fitness Equipment", "Team Sports", "Camping & Hiking", "Cycling", "Outdoor Accessories", "Sports Bags", "Water Bottles", "Recovery & Wellness"],
  "Baby & kids": ["Baby Sets", "Baby Care", "Toys & Games", "Kids' Clothing", "Strollers & Carriers", "Feeding Essentials", "Nursery Furniture", "Learning Toys", "School Essentials", "Kids' Shoes"],
  Automotive: ["Car Accessories", "Car Electronics", "Interior Accessories", "Exterior Accessories", "Motorcycle Accessories", "Tools & Equipment", "Car Care", "Vehicle Lighting", "Safety & Security", "Travel Accessories"],
  "Books & stationery": ["Books", "Notebooks & Journals", "Pens & Pencils", "Office Paper", "Art Supplies", "School Bags", "Planners & Diaries", "Learning Materials", "Craft Supplies", "Office Essentials"],
  "Health & wellness": ["Vitamins & Supplements", "First Aid", "Personal Wellness", "Fitness & Recovery", "Medical Supplies", "Health Monitors", "Oral Care", "Eye Care", "Sleep & Relaxation", "Mobility Aids"],
  "Pet supplies": ["Pet Food", "Beds & Bedding", "Collars & Leads", "Toys & Treats", "Grooming", "Feeding Accessories", "Pet Carriers", "Aquarium Supplies", "Health & Hygiene", "Training Accessories"],
  "Office supplies": ["Desk Accessories", "Office Chairs", "Storage & Filing", "Printers & Scanners", "Paper & Notebooks", "Pens & Markers", "Meeting Supplies", "Computer Accessories", "Office Furniture", "Business Essentials"],
  "Jewelry & watches": ["Women's Jewelry", "Watches", "Necklaces & Pendants", "Rings", "Bracelets", "Earrings", "Men's Accessories", "Jewelry Boxes", "Fashion Accessories", "Gift Sets"],
  Furniture: ["Living Room Furniture", "Bedroom Furniture", "Dining Furniture", "Office Furniture", "Sofas & Chairs", "Tables & Desks", "Storage Furniture", "Shelving", "Outdoor Furniture", "Mattresses"],
  "Garden & outdoors": ["Garden Tools", "Plants & Planters", "Outdoor Furniture", "Grills & Barbecue", "Lawn Care", "Watering & Irrigation", "Outdoor Lighting", "Camping Gear", "Patio Decor", "Pots & Garden Decor"],
  "Food & drinks": ["Fresh Produce", "Local Foods", "Snacks & Sweets", "Drinks & Beverages", "Pantry Staples", "Cooking Essentials", "Bakery", "Breakfast & Cereal", "Organic & Health Foods", "Food Gift Sets"]
};

const MEGA_MENU_IMAGE_HINTS: Array<{ keywords: string[]; src: string }> = [
  { keywords: ["phone", "smartphone", "tablet", "case", "charger", "power bank", "screen protector", "mobile", "smartwatch"], src: "/assets/product-image-placeholder.svg" },
  { keywords: ["headphone", "earbud", "keyboard", "monitor", "laptop", "desktop", "printer", "computer", "network", "cable", "storage device"], src: "/assets/product-image-placeholder.svg" },
  { keywords: ["jewelry", "necklace", "ring", "bracelet", "earring", "watch"], src: "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["home", "decor", "sofa", "furniture", "bedding", "rug", "curtain", "lighting", "garden", "patio", "plants", "kitchen", "utensil", "grill"], src: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["dress", "clothing", "women", "men", "jacket", "sweater", "shirt", "fashion", "coat", "activewear", "shoes", "sneaker", "bag", "handbag", "two-piece"], src: "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["beauty", "skincare", "makeup", "hair", "fragrance", "perfume", "bath", "nail", "grooming", "personal care"], src: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["grocery", "produce", "pantry", "snack", "drink", "food", "cooking", "bakery", "cereal"], src: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["baby", "kids", "toy", "nursery", "stroller", "feeding"], src: "https://images.unsplash.com/photo-1519689680058-324335c77eba?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["sports", "running", "fitness", "team sports", "cycling", "camping", "outdoor", "recovery"], src: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["automotive", "car", "vehicle", "motorcycle", "travel accessories"], src: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["book", "notebook", "stationery", "pen", "paper", "school", "learning", "office", "desk", "chair", "filing", "meeting"], src: "https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["health", "wellness", "first aid", "medical", "vitamin", "supplement", "oral care", "sleep"], src: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["pet", "aquarium", "collars", "leads", "treats", "grooming"], src: "https://images.unsplash.com/photo-1450778869180-41d0601e046e?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["appliance", "refrigerator", "blender", "fan", "laundry", "vacuum", "microwave", "dispenser"], src: "https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=240&h=240&q=80" },
  { keywords: ["featured", "top picks", "best sellers", "seasonal"], src: "https://images.unsplash.com/photo-1607082349566-187342175e2f?auto=format&fit=crop&w=240&h=240&q=80" }
];

const MEGA_MENU_DEFAULT_IMAGES = [
  "https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=240&h=240&q=80",
  "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?auto=format&fit=crop&w=240&h=240&q=80",
  "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=240&h=240&q=80",
  "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=240&h=240&q=80",
  "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=240&h=240&q=80"
];


type HeaderAnnouncement = {
  readonly title: string;
  readonly detail: string;
  readonly icon: "store" | "message" | "sparkles" | "heart" | "support" | "shield";
  readonly href: string;
};

const HEADER_ANNOUNCEMENT_GROUPS: readonly (readonly HeaderAnnouncement[])[] = [
  [
    { title: "Discover Ghanaian businesses", detail: "Find products from sellers across Ghana", icon: "store", href: "#products" },
    { title: "Contact sellers directly", detail: "Ask questions and arrange your purchase", icon: "message", href: "#products" },
    { title: "Fresh finds and featured deals", detail: "Explore new listings on Kejetia", icon: "sparkles", href: "#products" }
  ],
  [
    { title: "Explore local brands", detail: "Discover shops and business listings", icon: "store", href: "#products" },
    { title: "Save your favourites", detail: "Keep products together in your Wishlist", icon: "heart", href: "/?saved=1" },
    { title: "Need a hand?", detail: "Visit the Kejetia Help Centre", icon: "support", href: "/help" }
  ],
  [
    { title: "Browse more categories", detail: "Find everyday essentials and unique finds", icon: "sparkles", href: "#products" },
    { title: "Review product details", detail: "Check listing information before you decide", icon: "shield", href: "#products" },
    { title: "Shopping help in Asante Twi", detail: "Learn about Kejetia AI and available help options", icon: "support", href: "/help" }
  ],
  [
    { title: "One online mall, many local finds", detail: "Explore products in one place", icon: "store", href: "#products" },
    { title: "A more direct way to shop", detail: "Connect with sellers about your needs", icon: "message", href: "#products" },
    { title: "Support when you need it", detail: "Get help with using Kejetia Online Mall", icon: "support", href: "/help" }
  ]
];

type SeoProductLink = { slug: string; name: string };

export default function HomePage({ seoProductLinks = [] }: { seoProductLinks?: SeoProductLink[] }) {
  const [search, setSearch] = useState("");
  const [searchResultsVisible, setSearchResultsVisible] = useState(false);
  const [visualMatches, setVisualMatches] = useState<MarketplaceProduct[] | null>(null);
  const [visualSearchLoading, setVisualSearchLoading] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscribing, setVoiceTranscribing] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantAnswer, setAssistantAnswer] = useState("");
  const [assistantAnswerLanguage, setAssistantAnswerLanguage] = useState<Language>("en");
  const [assistantHistory, setAssistantHistory] = useState<AssistantMessage[]>([]);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantSpeechBusy, setAssistantSpeechBusy] = useState(false);
  const [assistantAudioUrl, setAssistantAudioUrl] = useState("");
  const [assistantAutoSpeak, setAssistantAutoSpeak] = useState(true);
  const assistantAudioRef = useRef<HTMLAudioElement | null>(null);
  const playAssistantAudioOnReadyRef = useRef(false);
  const imageSearchInputRef = useRef<HTMLInputElement | null>(null);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [accountAuthLoading, setAccountAuthLoading] = useState(true);
  const [superAdminSessionState, setSuperAdminSessionState] = useState<"checking" | "signed-in" | "signed-out" | "unknown">("checking");
  const [fullName, setFullName] = useState("");
  const [accountRole, setAccountRole] = useState("");
  const [sellerStatus, setSellerStatus] = useState("");
  const [hasCompanyAccount, setHasCompanyAccount] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Array<{ _id: string; title?: string; message?: string; body?: string; type?: string; read?: boolean; createdAt?: string | Date; link?: string }>>([]);
  const [notificationsUnreadCount, setNotificationsUnreadCount] = useState(0);
  const [messagesUnreadCount, setMessagesUnreadCount] = useState(0);
  const [notificationsNextCursor, setNotificationsNextCursor] = useState<string | null>(null);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [savedOpen, setSavedOpen] = useState(false);
  const savedWasOpenRef = useRef(false);
  const [accountSwitcherOpen, setAccountSwitcherOpen] = useState(false);
  const [supportMenuOpen, setSupportMenuOpen] = useState(false);
  const pinnedDropdownsRef = useRef<Set<string>>(new Set());

  function closeDropdownByUser(key: string, setOpen: (open: boolean) => void) {
    pinnedDropdownsRef.current.delete(key);
    setOpen(false);
  }

  function toggleDropdownByUser(key: string, isOpen: boolean, setOpen: (open: boolean) => void) {
    if (isOpen) {
      closeDropdownByUser(key, setOpen);
      return;
    }
    pinnedDropdownsRef.current.add(key);
    setOpen(true);
  }

  useEffect(() => {
    let hoverCloseTimer: ReturnType<typeof setTimeout> | null = null;
    const hoverMenus = [
      { key: "workspace", selector: ".workspace-menu-row, .workspace-menu-panel", setOpen: setMobileMenu },
      { key: "filters", selector: ".header-filter-wrap, .mobile-filter-panel", setOpen: setHeaderFiltersOpen },
      { key: "categories", selector: ".all-categories-wrap, #all-categories-menu", setOpen: setCategoryMenuOpen },
      // The backdrop is a page overlay, not part of the trigger-to-panel hover bridge.
      { key: "megaCategories", selector: ".kejetia-category-mega-wrap, .kejetia-category-mega-menu", setOpen: setMegaMenuOpen },
      { key: "languageMenu", selector: ".storefront-language-wrap", setOpen: setLanguageMenuOpen },
      { key: "accountMenu", selector: ".account-switcher-wrap", setOpen: setAccountSwitcherOpen },
      { key: "wishlistMenu", selector: ".saved-wrap, .mobile-saved-panel", setOpen: setSavedOpen },
      { key: "supportMenu", selector: ".header-support-menu-wrap", setOpen: setSupportMenuOpen },
    ];
    function menuFor(target: Element) { return hoverMenus.find((menu) => target.closest(menu.selector)); }
    function clearHoverCloseTimer() {
      if (hoverCloseTimer) {
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = null;
      }
    }
    const hoverMenuSelectors = [
      ".workspace-menu-row, .workspace-menu-panel",
      ".header-filter-wrap, .mobile-filter-panel",
      ".all-categories-wrap, #all-categories-menu",
      ".kejetia-category-mega-wrap, .kejetia-category-mega-menu",
      ".storefront-language-wrap",
      ".account-switcher-wrap",
      ".saved-wrap, .mobile-saved-panel",
      ".header-support-menu-wrap",
    ];
    function closeDropdownsOutside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;

      // Preserve the menu being used. Close only menus outside the pointer
      // target and clear only those menus' pins, so an in-panel click cannot
      // leave stale pin state or unpin a menu the user is still interacting with.
      if (!target.closest(".notification-wrap, .mobile-notification-panel")) setNotificationsOpen(false);
      if (!target.closest(".saved-wrap, .mobile-saved-panel")) {
        setSavedOpen(false);
        pinnedDropdownsRef.current.delete("wishlistMenu");
      }
      if (!target.closest(".account-switcher-wrap")) {
        setAccountSwitcherOpen(false);
        pinnedDropdownsRef.current.delete("accountMenu");
      }
      if (!target.closest(".header-support-menu-wrap")) {
        setSupportMenuOpen(false);
        pinnedDropdownsRef.current.delete("supportMenu");
      }
      if (!target.closest(".header-filter-wrap, .mobile-filter-panel")) {
        setHeaderFiltersOpen(false);
        pinnedDropdownsRef.current.delete("filters");
      }
      if (!target.closest(".storefront-language-wrap")) {
        setLanguageMenuOpen(false);
        pinnedDropdownsRef.current.delete("languageMenu");
      }
      if (!target.closest(".all-categories-wrap, #all-categories-menu")) {
        setCategoryMenuOpen(false);
        pinnedDropdownsRef.current.delete("categories");
      }
      if (!target.closest(".kejetia-category-mega-wrap, .kejetia-category-mega-menu, .kejetia-category-backdrop")) {
        setMegaMenuOpen(false);
        pinnedDropdownsRef.current.delete("megaCategories");
      }
      if (!target.closest(".workspace-menu-row, .workspace-menu-panel")) {
        setMobileMenu(false);
        pinnedDropdownsRef.current.delete("workspace");
      }
    }

    // Open menus when the mouse enters a trigger or panel, rather than on every
    // pointer movement. This preserves intentional click-to-close and avoids
    // closing menus while the pointer crosses small trigger/panel gaps.
    function openDropdownOnHover(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const active = menuFor(target);
      // Page content must not cancel a pending dropdown dismissal.
      if (!active) return;
      clearHoverCloseTimer();
      const related = event.relatedTarget;
      // Moving within the same menu should not toggle it or undo click-to-close.
      if (related instanceof Element && related.closest(active.selector)) return;

      // A hover transition switches to the newly entered menu, while pinned
      // menus remain under explicit user control.
      hoverMenus.forEach((menu) => {
        if (menu.key !== active.key && !pinnedDropdownsRef.current.has(menu.key)) {
          menu.setOpen(false);
        }
      });
      if (pinnedDropdownsRef.current.has(active.key)) return;
      hoverMenus.forEach((menu) => {
        if (!pinnedDropdownsRef.current.has(menu.key)) {
          menu.setOpen(menu.key === active.key);
        }
      });
    }

    function closeDropdownsAfterPointerLeaves(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const active = menuFor(target);
      if (!active) return;
      if (pinnedDropdownsRef.current.has(active.key)) return;

      const pointerDestination = event.relatedTarget;
      // Pointer movement inside the same menu is not a leave. Entering another
      // menu is handled by its pointerover event, which closes this one.
      if (pointerDestination instanceof Element &&
          (pointerDestination.closest(active.selector) ||
           hoverMenus.some((menu) => menu.key !== active.key && pointerDestination.closest(menu.selector)))) {
        return;
      }

      clearHoverCloseTimer();
      hoverCloseTimer = setTimeout(() => {
        hoverCloseTimer = null;
        if (!pinnedDropdownsRef.current.has(active.key)) active.setOpen(false);
      }, 180);
    }

    function closeDropdownsOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (hoverCloseTimer) {
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = null;
      }
      clearHoverCloseTimer();
      hoverMenus.forEach((menu) => { menu.setOpen(false); pinnedDropdownsRef.current.delete(menu.key); });
      pinnedDropdownsRef.current.clear();
      setNotificationsOpen(false);
      setSavedOpen(false);
      setAccountSwitcherOpen(false);
      setSupportMenuOpen(false);
      
      setHeaderFiltersOpen(false);
      setLanguageMenuOpen(false);
      setCategoryMenuOpen(false);
      setMegaMenuOpen(false);
      setMobileMenu(false);
    }

    document.addEventListener("pointerdown", closeDropdownsOutside);
    document.addEventListener("pointerover", openDropdownOnHover);
    document.addEventListener("pointerout", closeDropdownsAfterPointerLeaves);
    document.addEventListener("keydown", closeDropdownsOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeDropdownsOutside);
      document.removeEventListener("pointerover", openDropdownOnHover);
      document.removeEventListener("pointerout", closeDropdownsAfterPointerLeaves);
      document.removeEventListener("keydown", closeDropdownsOnEscape);
      clearHoverCloseTimer();
      if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
    };
  }, []);
  useEffect(() => {
    let active = true;
    let requestId = 0;
    async function refreshAccountSession() {
      const currentRequest = ++requestId;
      setAccountAuthLoading(true);
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
        const data = await response.json().catch(() => ({}));
        if (!active || currentRequest !== requestId) return;
        const user = response.ok && data?.authenticated === true ? data.user : null;
        setIsAuthenticated(Boolean(user));
        setProfilePhotoUrl(user?.profilePhotoUrl || null);
        setFullName([user?.firstName || user?.legalFirstName, user?.surname || user?.lastName || user?.legalSurname].filter((part): part is string => typeof part === "string" && part.trim().length > 0).map(part => part.trim()).join(" "));
        setAccountRole(String(user?.role || "").toLowerCase());
        setSellerStatus(String(user?.sellerStatus || "").toLowerCase());
        setHasCompanyAccount(Boolean(user?.advertiserAccount));
        if (!user) {
          setAccountSwitcherOpen(false);
          pinnedDropdownsRef.current.delete("accountMenu");
        }
        if (!user) setAccountSwitcherOpen(false); pinnedDropdownsRef.current.delete("accountMenu");
      } catch {
        if (active && currentRequest === requestId) {
          setIsAuthenticated(false);
          setProfilePhotoUrl(null);
          setFullName("");
          setAccountRole("");
          setSellerStatus("");
          setHasCompanyAccount(false);
          setAccountSwitcherOpen(false);
          pinnedDropdownsRef.current.delete("accountMenu");
          setAccountSwitcherOpen(false); pinnedDropdownsRef.current.delete("accountMenu");
        }
      } finally {
        if (active && currentRequest === requestId) setAccountAuthLoading(false);
      }
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refreshAccountSession();
    }
    void refreshAccountSession();
    window.addEventListener("focus", refreshAccountSession);
    window.addEventListener("pageshow", refreshAccountSession);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshAccountSession);
      window.removeEventListener("pageshow", refreshAccountSession);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
  useEffect(() => {
    let active = true;
    async function refreshSuperAdminSession() {
      try {
        const response = await fetch("/api/super-admin/auth/me", { cache: "no-store", credentials: "same-origin" });
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (response.ok && data?.authenticated === true) {
          setSuperAdminSessionState("signed-in");
        } else if (response.status === 401 || (response.ok && data?.authenticated === false)) {
          setSuperAdminSessionState("signed-out");
        } else {
          // Do not show a guest sign-in prompt when privileged-session status is unknown.
          setSuperAdminSessionState("unknown");
        }
      } catch {
        if (active) setSuperAdminSessionState("unknown");
      }
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refreshSuperAdminSession();
    }
    void refreshSuperAdminSession();
    window.addEventListener("focus", refreshSuperAdminSession);
    window.addEventListener("pageshow", refreshSuperAdminSession);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshSuperAdminSession);
      window.removeEventListener("pageshow", refreshSuperAdminSession);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
  
  const [catalogue, setCatalogue] = useState<MarketplaceProduct[]>([]);
  const [catalogueStatus, setCatalogueStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [catalogueParams, setCatalogueParams] = useState("limit=24");
  const [catalogueQueryVersion, setCatalogueQueryVersion] = useState(0);
  const [catalogueOffset, setCatalogueOffset] = useState(0);
  const [catalogueHasMore, setCatalogueHasMore] = useState(false);
  const [catalogueLoadingMore, setCatalogueLoadingMore] = useState(false);
  const [catalogueBrands, setCatalogueBrands] = useState<string[]>([]);
  const [catalogueTotal, setCatalogueTotal] = useState(0);
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeBusinessType, setActiveBusinessType] = useState("");
  const [activeBrand, setActiveBrand] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minRating, setMinRating] = useState("");
  const [stockStatus, setStockStatus] = useState("");
  const [dealsOnly, setDealsOnly] = useState(false);
  const [sort, setSort] = useState("featured");
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [wishlistReady, setWishlistReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<(Product & { images?: string[]; description?: string; sizes?: string[]; colors?: string[]; options?: Record<string,string[]>; stock?: number; sku?: string; brand?: string; warranty?: string; shippingInfo?: string; condition?: string; promotion?: MarketplacePromotion }) | null>(null);
  useEffect(() => { if (selectedProduct?.id) void trackMarketplaceEvent("product_view"); }, [selectedProduct?.id]);
  const [vendorContact, setVendorContact] = useState<{ phone: string; whatsappPhone: string; whatsappSameAsPhone: boolean } | null>(null);
  useEffect(() => {
    if (!selectedProduct?.id) { setVendorContact(null); return; }
    let active = true;
    setVendorContact(null);
    void fetch("/api/products/" + encodeURIComponent(selectedProduct.id), { cache: "no-store" })
      .then(async response => {
        const payload = await response.json().catch(() => ({}));
        if (active && response.ok && payload.vendorContact) setVendorContact(payload.vendorContact);
      }).catch(() => { if (active) setVendorContact(null); });
    return () => { active = false; };
  }, [selectedProduct?.id]);
  const [activePhoto, setActivePhoto] = useState(0);
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const categoryMenuRef = useRef<HTMLDivElement | null>(null);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [megaMenuActiveCategory, setMegaMenuActiveCategory] = useState("Featured");
  const [headerFiltersOpen, setHeaderFiltersOpen] = useState(false);
  const [language, setLanguage] = useState<Language>("en");
  useEffect(() => { try { const saved = window.localStorage.getItem("kejetia-language"); if (saved === "en" || saved === "tw" || saved === "fr") setLanguage(saved); } catch {} }, []);
  useEffect(() => {
    try { window.localStorage.setItem("kejetia-language", language); } catch {}
    document.documentElement.lang = language === "tw" ? "tw-GH" : language;
    const onLanguageChange = (event: Event) => {
      const next = (event as CustomEvent<unknown>).detail;
      if (next === "en" || next === "tw" || next === "fr") setLanguage(next);
    };
    window.addEventListener("kejetia:language-change", onLanguageChange);
    return () => window.removeEventListener("kejetia:language-change", onLanguageChange);
  }, [language]);
  const [homeHeroIndex, setHomeHeroIndex] = useState(0);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionPreference.matches) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setHomeHeroIndex((current) => (current + 1) % HOME_HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  useEffect(() => { try { window.localStorage.setItem("kejetia-language", language); } catch {} }, [language]);
  const [spotlightCollection, setSpotlightCollection] = useState<"featured" | "top-rated" | "new-arrivals" | "best-deals" | "popular-picks" | "black-friday" | "akwaaba" | "christmas" | "eid" | "akwasidae" | "lucky-day-sales" | "bronya-akyedee" | "otekokooso" | "opemsuo" | "flash-sale" | "limited-time" | "percentage-off">("featured");
  const [activeAdCampaigns, setActiveAdCampaigns] = useState<Array<{id:string;name:string;placement:string;creativeUrl:string;creativeText:string;destinationUrl:string;endAt:string}>>([]);
  const [activeFeaturedSeasonalKey, setActiveFeaturedSeasonalKey] = useState<string | null>(null);
  const previousFeaturedSeasonalKey = useRef<string | null | undefined>(undefined);
  const [activeAdIndex, setActiveAdIndex] = useState(0);
  useEffect(() => {
    let active = true;
    const refreshSeasonalCalendar = async () => {
      try {
        const response = await fetch("/api/featured-promotion-calendar", { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!active || !response.ok) return;
        const key = typeof payload.activeKey === "string" && seasonalFeaturedKeys.has(payload.activeKey) ? payload.activeKey : null;
        setActiveFeaturedSeasonalKey(key);
        setSpotlightCollection(current => seasonalFeaturedKeys.has(current) && current !== key ? "featured" : current);
      } catch { if (active) setActiveFeaturedSeasonalKey(null); }
    };
    void refreshSeasonalCalendar();
    const timer = window.setInterval(() => void refreshSeasonalCalendar(), 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const [premiumPageIndex, setPremiumPageIndex] = useState(0);
  useEffect(() => {
    if (previousFeaturedSeasonalKey.current !== undefined && previousFeaturedSeasonalKey.current !== activeFeaturedSeasonalKey) {
      setCatalogueQueryVersion(current => current + 1);
    }
    previousFeaturedSeasonalKey.current = activeFeaturedSeasonalKey;
  }, [activeFeaturedSeasonalKey]);

  const [premiumCardsPerPage, setPremiumCardsPerPage] = useState(2);
  useEffect(() => {
    const spotlightCount = HOMEPAGE_PROMOTION_SLOT_COUNT;
    if (spotlightCount < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActiveAdIndex(current => (current + 1) % spotlightCount), 6500);
    return () => window.clearInterval(timer);
  }, [activeAdCampaigns]);
  const [sponsoredAdIndex, setSponsoredAdIndex] = useState(0);
  const [videoAdIndex, setVideoAdIndex] = useState(0);
  const videoAdAdvanceLock = useRef(false);
  const advanceVideoAd = useCallback(() => {
    const videoCount = activeAdCampaigns.filter(c =>
      c.placement === "dedicated_video" && /\.(mp4|webm|mov)(?:[?#]|$)/i.test(c.creativeUrl)
    ).length;
    if (videoCount < 2 || videoAdAdvanceLock.current) return;
    videoAdAdvanceLock.current = true;
    setVideoAdIndex(index => (index + 1) % videoCount);
  }, [activeAdCampaigns]);
  useEffect(() => {
    videoAdAdvanceLock.current = false;
  }, [videoAdIndex, activeAdCampaigns]);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const updateCardsPerPage = () => setPremiumCardsPerPage(media.matches ? 1 : 2);
    updateCardsPerPage();
    media.addEventListener("change", updateCardsPerPage);
    return () => media.removeEventListener("change", updateCardsPerPage);
  }, []);
  const premiumAdCount = useMemo(
    () => activeAdCampaigns.filter(c => ["festival_takeover", "brand_store"].includes(c.placement) && c.creativeUrl).length,
    [activeAdCampaigns]
  );
  const premiumPageCount = Math.max(1, Math.ceil(premiumAdCount / premiumCardsPerPage));
  useEffect(() => {
    if (premiumPageCount < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setPremiumPageIndex(current => (current + 1) % premiumPageCount), 7000);
    return () => window.clearInterval(timer);
  }, [premiumPageCount]);
  useEffect(() => {
    const sponsoredCount = HOMEPAGE_PROMOTION_SLOT_COUNT;
    if (sponsoredCount < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setSponsoredAdIndex(current => (current + 1) % sponsoredCount), 6000);
    return () => window.clearInterval(timer);
  }, [activeAdCampaigns]);
  useEffect(() => {
    let cancelled = false;
    const loadActiveCampaigns = async () => {
      try {
        const response = await fetch("/api/advertising/active", { cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json();
        const campaigns = Array.isArray(payload?.campaigns) ? payload.campaigns.filter((item: unknown) =>
          Boolean(item && typeof item === "object" && typeof (item as {id?:unknown}).id === "string" && typeof (item as {placement?:unknown}).placement === "string")
        ) : [];
        if (!cancelled) setActiveAdCampaigns(campaigns);
      } catch { if (!cancelled) setActiveAdCampaigns([]); }
    };
    void loadActiveCampaigns();
    return () => { cancelled = true; };
  }, []);
  const [promoIndex, setPromoIndex] = useState(0);
  const [promoOrder, setPromoOrder] = useState<string[]>([]);
  const categoryRailRef = useRef<HTMLDivElement | null>(null);
  const [categoryRailPaused, setCategoryRailPaused] = useState(false);
  const t = (key: string) => translations[language][key] || translations.en[key] || key;
  const conversationStarters = language === "tw"
    ? ["Ade yi da so wɔ hɔ?","Mɛtumi ahu mfonini foforo?","Wobɛtumi atew boɔ no so?","Yɛbɛhyia wɔ he?","Wode bɛba me nkyɛn?","Ade yi tebea yɛ sɛn?","Mɛtumi anya boɔ pa?"]
    : language === "fr"
      ? ["Cet article est-il disponible ?","Puis-je voir plus de photos ?","Le prix est-il négociable ?","Où pouvons-nous nous rencontrer ?","Proposez-vous la livraison ?","Quel est son état ?","Un meilleur prix est-il possible ?"]
      : ["Is this item still available?","Can I see more photos?","Is the price negotiable?","Where can we meet?","Do you offer delivery?","What condition is it in?","Can you offer a better price?"];
  const conversationStarterRailRef = useRef<HTMLDivElement | null>(null);
  const conversationStarterPauseRef = useRef(false);
  const conversationStarterDirectionRef = useRef<1 | -1>(1);
  const conversationStarterDragRef = useRef<{ x: number; left: number; moved: boolean }>({ x: 0, left: 0, moved: false });
  const conversationStarterSuppressClickRef = useRef(false);
  useEffect(() => {
    const rail = conversationStarterRailRef.current;
    if (!rail) return;
    const timer = window.setInterval(() => {
      if (conversationStarterPauseRef.current || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const maxScroll = rail.scrollWidth - rail.clientWidth;
      if (maxScroll <= 0) return;
      if (rail.scrollLeft >= maxScroll - 1) conversationStarterDirectionRef.current = -1;
      else if (rail.scrollLeft <= 1) conversationStarterDirectionRef.current = 1;
      rail.scrollLeft = Math.max(0, Math.min(maxScroll, rail.scrollLeft + conversationStarterDirectionRef.current * 0.75));
    }, 30);
    return () => window.clearInterval(timer);
  }, [selectedProduct?.id, language]);

  useEffect(() => {
    const finishConversationStarterDrag = () => {
      if (conversationStarterDragRef.current.moved) conversationStarterSuppressClickRef.current = true;
      conversationStarterDragRef.current.moved = false;
      conversationStarterPauseRef.current = false;
    };
    window.addEventListener("mouseup", finishConversationStarterDrag);
    return () => window.removeEventListener("mouseup", finishConversationStarterDrag);
  }, []);
  const refreshCatalogue = (params: string) => {
    setVisualMatches(null);
    setCatalogueParams(params);
    setCatalogueQueryVersion((version) => version + 1);
  };
  const currentCatalogueFilters = (): CatalogueQueryFilters => ({
    brand: activeBrand,
    minPrice,
    maxPrice,
    minRating,
    stockStatus,
    dealsOnly,
    sort
  });
  const refreshCatalogueWithFilters = (
    overrides: Partial<CatalogueQueryFilters> = {},
    searchValue = search,
    category = activeCategory,
    businessType = activeBusinessType
  ): boolean => {
    const filters = { ...currentCatalogueFilters(), ...overrides };
    const min = filters.minPrice?.trim();
    const max = filters.maxPrice?.trim();
    const minValue = min === undefined || min === "" ? null : Number(min);
    const maxValue = max === undefined || max === "" ? null : Number(max);
    const ratingValue = filters.minRating?.trim() ? Number(filters.minRating) : null;
    if ((minValue !== null && (!Number.isFinite(minValue) || minValue < 0 || minValue > 1_000_000_000)) ||
        (maxValue !== null && (!Number.isFinite(maxValue) || maxValue < 0 || maxValue > 1_000_000_000))) {
      setNotice("Enter prices between GH₵0 and GH₵1,000,000,000.");
      return false;
    }
    if (minValue !== null && maxValue !== null && minValue > maxValue) {
      setNotice("Minimum price cannot exceed maximum price.");
      return false;
    }
    if (ratingValue !== null && (!Number.isFinite(ratingValue) || ratingValue < 0 || ratingValue > 5)) {
      setNotice("Minimum rating must be between 0 and 5 stars.");
      return false;
    }
    setNotice("");
    refreshCatalogue(buildCatalogueQuery(searchValue, category, businessType, filters));
    return true;
  };

  useEffect(() => {
    if (!assistantAudioUrl) return;
    const player = assistantAudioRef.current;
    if (!player) return;
    // Slow the generated audio itself; prompt instructions alone do not control playback speed.
    player.playbackRate = 0.78;
    if (!playAssistantAudioOnReadyRef.current) return;
    playAssistantAudioOnReadyRef.current = false;
    void player.play().catch(() => {
      setNotice("Audio is ready. Press Play in the response player if automatic playback is blocked.");
    });
  }, [assistantAudioUrl]);

  useEffect(() => {
    if (!assistantAudioUrl) return;
    return () => URL.revokeObjectURL(assistantAudioUrl);
  }, [assistantAudioUrl]);


  useEffect(() => {
    const track = categoryRailRef.current;
    if (!track || categoryRailPaused) return;

    // Avoid spending CPU on an off-screen rail, hidden tab, or users who ask
    // for reduced motion. Use a predictable interval and a visible, fractional-safe scroll increment.
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionPreference.matches || document.visibilityState !== "visible") return;

    let inViewport = false;
    let timer: number | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      inViewport = Boolean(entry?.isIntersecting);
      if (!inViewport && timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      } else if (inViewport && timer === undefined) {
        timer = window.setInterval(() => {
          const currentTrack = categoryRailRef.current;
          if (!currentTrack || currentTrack.scrollWidth <= currentTrack.clientWidth) return;
          const atEnd = currentTrack.scrollLeft + currentTrack.clientWidth >= currentTrack.scrollWidth - 2;
          if (atEnd) currentTrack.scrollTo({ left: 0, behavior: "auto" });
          else currentTrack.scrollLeft += 0.6;
        }, 100);
      }
    }, { threshold: 0.01 });

    const stopWhenHidden = () => {
      if (document.visibilityState !== "visible" && timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      } else if (document.visibilityState === "visible" && inViewport && !motionPreference.matches && timer === undefined) {
        timer = window.setInterval(() => {
          const currentTrack = categoryRailRef.current;
          if (!currentTrack || currentTrack.scrollWidth <= currentTrack.clientWidth) return;
          const atEnd = currentTrack.scrollLeft + currentTrack.clientWidth >= currentTrack.scrollWidth - 2;
          if (atEnd) currentTrack.scrollTo({ left: 0, behavior: "auto" });
          else currentTrack.scrollLeft += 0.6;
        }, 100);
      }
    };

    observer.observe(track);
    document.addEventListener("visibilitychange", stopWhenHidden);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", stopWhenHidden);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [categoryRailPaused]);

  const pauseCategoryRailTemporarily = () => {
    setCategoryRailPaused(true);
    window.setTimeout(() => setCategoryRailPaused(false), 4500);
  };

  const categoryName = (name: string) => categoryTranslations[language][name] || name;
  const availableBrands = catalogueBrands;
  const resetFilters = () => {
    setActiveCategory("All"); setActiveBusinessType(""); setActiveBrand("");
    setMinPrice(""); setMaxPrice(""); setMinRating(""); setStockStatus("");
    setDealsOnly(false); setSort("featured"); setSearch(""); setVisualMatches(null); setNotice("");
    refreshCatalogue(buildCatalogueQuery("", "All", "", { brand: "", minPrice: "", maxPrice: "", minRating: "", stockStatus: "", dealsOnly: false, sort: "featured" }));
  };

  const filtered = useMemo(() => {
    // The normal catalogue has already been filtered, sorted, counted and paginated
    // by the API. Only image-search results need local filtering because they come
    // from a separate visual-search response.
    if (visualMatches === null) return catalogue;
    const q = search.trim().toLowerCase();
    const result = visualMatches.filter((p) => {
      const matchesSearch = !q || [p.name, p.category, p.seller, p.storeName || "", p.description || "", p.brand || ""].some((value) => value.toLowerCase().includes(q));
      const matchesCategory = activeCategory === "All" || p.category.toLowerCase() === activeCategory.toLowerCase();
      const matchesBusinessType = !activeBusinessType || (p.businessType || "").toLowerCase() === activeBusinessType;
      const matchesBrand = !activeBrand || (p.brand || "").toLowerCase() === activeBrand.toLowerCase();
      const matchesMinPrice = minPrice === "" || p.price >= Number(minPrice);
      const matchesMaxPrice = maxPrice === "" || p.price <= Number(maxPrice);
      const matchesRating = minRating === "" || p.rating >= Number(minRating);
      const stock = p.stock;
      const matchesStock = !stockStatus || (stockStatus === "in-stock" ? typeof stock === "number" && Number.isFinite(stock) && stock > 0 : typeof stock === "number" && Number.isFinite(stock) && stock < 1);
      const matchesDeals = !dealsOnly || productPricing(p).hasDiscount;
      return matchesSearch && matchesCategory && matchesBusinessType && matchesBrand && matchesMinPrice && matchesMaxPrice && matchesRating && matchesStock && matchesDeals;
    });
    if (sort === "price-low") result.sort((a, b) => a.price - b.price);
    if (sort === "price-high") result.sort((a, b) => b.price - a.price);
    if (sort === "rating") result.sort((a, b) => b.rating - a.rating);
    return result;
  }, [catalogue, visualMatches, search, activeCategory, activeBusinessType, activeBrand, minPrice, maxPrice, minRating, stockStatus, dealsOnly, sort]);

  const [spotlightProducts, setSpotlightProducts] = useState<MarketplaceProduct[]>([]);
  const [spotlightStatus, setSpotlightStatus] = useState<"loading" | "loaded" | "error">("loaded");
  const [spotlightOffset, setSpotlightOffset] = useState(0);
  const [spotlightHasMore, setSpotlightHasMore] = useState(false);
  const [spotlightLoadingMore, setSpotlightLoadingMore] = useState(false);
  const [spotlightTotal, setSpotlightTotal] = useState(0);
  const [spotlightRefreshVersion, setSpotlightRefreshVersion] = useState(0);
  const spotlightActiveKeyRef = useRef(`${spotlightCollection}:${spotlightRefreshVersion}`);
  const spotlightPaginationControllerRef = useRef<AbortController | null>(null);
  spotlightActiveKeyRef.current = `${spotlightCollection}:${spotlightRefreshVersion}`;

  useEffect(() => {
    spotlightPaginationControllerRef.current?.abort();
    spotlightPaginationControllerRef.current = null;
    setSpotlightLoadingMore(false);
    if (spotlightCollection === "featured") {
      setSpotlightProducts([]);
      setSpotlightStatus("loaded");
      setSpotlightOffset(0);
      setSpotlightHasMore(false);
      setSpotlightTotal(0);
      return;
    }
    const controller = new AbortController();
    setSpotlightProducts([]);
    setSpotlightStatus("loading");
    setSpotlightOffset(0);
    setSpotlightHasMore(false);
    setSpotlightTotal(0);
    const params = new URLSearchParams({ spotlight: spotlightCollection, limit: "12", offset: "0" });
    fetch(`/api/products?${params.toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("This collection is temporarily unavailable.");
        return await response.json() as CatalogueApiPayload;
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        const items = mapCatalogueItems(payload.items);
        setSpotlightProducts(items);
        setSpotlightOffset(typeof payload.pagination?.nextOffset === "number" ? payload.pagination.nextOffset : items.length);
        setSpotlightHasMore(payload.pagination?.hasMore === true);
        setSpotlightTotal(typeof payload.pagination?.total === "number" && Number.isFinite(payload.pagination.total) ? Math.max(0, payload.pagination.total) : items.length);
        setSpotlightStatus("loaded");
      })
      .catch((error) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setSpotlightProducts([]);
        setSpotlightHasMore(false);
        setSpotlightTotal(0);
        setSpotlightStatus("error");
      });
    return () => {
      controller.abort();
      spotlightPaginationControllerRef.current?.abort();
      spotlightPaginationControllerRef.current = null;
    };
  }, [spotlightCollection, spotlightRefreshVersion]);

  async function contactSellerOnWhatsApp(product: MarketplaceProduct) {
    if (product.name.startsWith("DEMO —") && /demo only/i.test(product.seller || "")) {
      setNotice("Demo");
      return;
    }
    const popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    try {
      const response = await fetch("/api/products/" + encodeURIComponent(product.id), { cache: "no-store" });
      const payload = await response.json().catch(() => ({})) as {
        vendorContact?: { phone?: string; whatsappPhone?: string; whatsappSameAsPhone?: boolean };
      };
      if (!response.ok || !payload.vendorContact) throw new Error("Seller contact details are not available for this listing yet.");
      const contact = payload.vendorContact;
      const rawNumber = contact.whatsappPhone || (contact.whatsappSameAsPhone ? contact.phone : "");
      let number = String(rawNumber || "").replace(/\D/g, "");
      if (number.startsWith("00")) number = number.slice(2);
      if (number.startsWith("0") && number.length === 10) number = "233" + number.slice(1);
      if (!/^\d{8,15}$/.test(number)) throw new Error("The seller has not provided a valid WhatsApp number.");
      const productUrl = new URL(window.location.origin + "/");
      productUrl.searchParams.set("product", product.id);
      productUrl.hash = "products";
      const message = [
        "Hello, I’m interested in " + product.name + " on Kejetia Online Mall.",
        "Listed price: " + ghanaCedis(productPricing(product).price),
        "Product link: " + productUrl.toString(),
        "Is this product currently available? Please confirm availability, final price, delivery and payment details."
      ].join("\n");
      const whatsappUrl = "https://wa.me/" + number + "?text=" + encodeURIComponent(message);
      if (popup) popup.location.href = whatsappUrl;
      else window.location.assign(whatsappUrl);
    } catch (error) {
      if (popup) popup.close();
      setNotice(error instanceof Error ? error.message : "WhatsApp contact is temporarily unavailable.");
    }
  }

  async function callSeller(product: MarketplaceProduct) {
    if (product.name.startsWith("DEMO —") && /demo only/i.test(product.seller || "")) {
      setNotice("Demo samples do not have real seller contact details.");
      return;
    }
    try {
      const response = await fetch("/api/products/" + encodeURIComponent(product.id), { cache: "no-store" });
      const payload = await response.json().catch(() => ({})) as {
        vendorContact?: { phone?: string };
      };
      const rawNumber = payload.vendorContact?.phone || "";
      let number = String(rawNumber).replace(/\D/g, "");
      if (number.startsWith("00")) number = number.slice(2);
      if (number.startsWith("0") && number.length === 10) number = "233" + number.slice(1);
      if (!response.ok || !payload.vendorContact || !/^\d{8,15}$/.test(number)) {
        throw new Error("Seller call details are not available for this listing yet.");
      }
      window.location.assign("tel:+" + number);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Calling this seller is temporarily unavailable.");
    }
  }

  const displayedProducts = useMemo(() => {
    if (spotlightCollection === "featured") return filtered;
    return spotlightProducts;
  }, [filtered, spotlightCollection, spotlightProducts]);
  useEffect(() => {
    if (catalogueStatus !== "loaded" || typeof window === "undefined") return;
    const requestedProductId = new URLSearchParams(window.location.search).get("product");
    if (!requestedProductId) return;
    const requestedProduct = catalogue.find((product) => product.id === requestedProductId);
    if (requestedProduct) {
      setSelectedProduct(requestedProduct);
      setActivePhoto(0);
      setSelectedSize("");
      setSelectedColor("");
    }
  }, [catalogue, catalogueStatus]);

  const activeCollectionStatus = spotlightCollection === "featured" ? catalogueStatus : spotlightStatus;
  const activeCollectionHasMore = spotlightCollection === "featured" ? catalogueHasMore : spotlightHasMore;

  async function loadMoreSpotlightProducts() {
    if (spotlightLoadingMore || !spotlightHasMore || spotlightCollection === "featured") return;
    const requestKey = `${spotlightCollection}:${spotlightRefreshVersion}`;
    const controller = new AbortController();
    spotlightPaginationControllerRef.current?.abort();
    spotlightPaginationControllerRef.current = controller;
    setSpotlightLoadingMore(true);
    try {
      const params = new URLSearchParams({ spotlight: spotlightCollection, limit: "12", offset: String(spotlightOffset) });
      const response = await fetch(`/api/products?${params.toString()}`, { cache: "no-store", signal: controller.signal });
      const payload = await response.json().catch(() => ({})) as CatalogueApiPayload;
      if (requestKey !== spotlightActiveKeyRef.current || controller.signal.aborted) return;
      if (!response.ok) throw new Error("More collection products are temporarily unavailable.");
      const items = mapCatalogueItems(payload.items);
      const rawCount = Array.isArray(payload.items) ? payload.items.length : items.length;
      setSpotlightProducts((current) => {
        const knownIds = new Set(current.map((product) => product.id));
        return [...current, ...items.filter((product) => !knownIds.has(product.id))];
      });
      setSpotlightOffset(typeof payload.pagination?.nextOffset === "number" ? payload.pagination.nextOffset : spotlightOffset + rawCount);
      setSpotlightHasMore(payload.pagination?.hasMore === true);
      if (typeof payload.pagination?.total === "number" && Number.isFinite(payload.pagination.total)) setSpotlightTotal(Math.max(0, payload.pagination.total));
    } catch (error) {
      if (controller.signal.aborted || requestKey !== spotlightActiveKeyRef.current) return;
      setNotice(error instanceof Error ? error.message : "More collection products are temporarily unavailable.");
    } finally {
      if (requestKey === spotlightActiveKeyRef.current) setSpotlightLoadingMore(false);
      if (spotlightPaginationControllerRef.current === controller) spotlightPaginationControllerRef.current = null;
    }
  }

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setCatalogueStatus("loading");
    setCatalogue([]);
    setCatalogueOffset(0);
    setCatalogueHasMore(false);
    const params = new URLSearchParams(catalogueParams);
    params.set("limit", "24");
    params.set("offset", "0");
    fetch(`/api/products?${params.toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Catalogue unavailable");
        return await response.json() as CatalogueApiPayload;
      })
      .then((payload) => {
        if (!active) return;
        const items = mapCatalogueItems(payload.items);
        setCatalogue(items);
        setCatalogueTotal(typeof payload.pagination?.total === "number" && Number.isFinite(payload.pagination.total) ? Math.max(0, payload.pagination.total) : items.length);
        if (Array.isArray(payload.brands)) {
          setCatalogueBrands(Array.from(new Set(payload.brands.filter((value): value is string => typeof value === "string" && value.trim().length > 0).map((value) => value.trim()))).sort((a, b) => a.localeCompare(b)));
        }
        setCatalogueOffset(typeof payload.pagination?.nextOffset === "number" ? payload.pagination.nextOffset : items.length);
        setCatalogueHasMore(payload.pagination?.hasMore === true);
        setCatalogueStatus("loaded");
      })
      .catch(() => { if (active) setCatalogueStatus("error"); });
    return () => { active = false; controller.abort(); };
  }, [catalogueParams, catalogueQueryVersion]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("kejetia-market-saved-products");
      if (saved) { const parsed: unknown = JSON.parse(saved); if (Array.isArray(parsed)) setWishlist(parsed.filter((id): id is string => typeof id === "string")); }
    } catch { /* Ignore invalid saved-product data. */ }
    setWishlistReady(true);
  }, []);
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const wantsSaved = params.get("saved") === "1";
      const wantsNotifications = params.get("notifications") === "1";
      if (accountAuthLoading) return;
      if ((wantsSaved || wantsNotifications) && !isAuthenticated) {
        const returnTo = wantsSaved ? "/?saved=1" : "/?notifications=1";
        window.location.replace("/account?returnTo=" + encodeURIComponent(returnTo) + "&authReason=" + (wantsSaved ? "saved" : "notifications"));
        return;
      }
      if (wantsSaved && isAuthenticated) setSavedOpen(true);
      if (wantsNotifications && isAuthenticated) setNotificationsOpen(true);
    } catch { /* Panels remain available from the header. */ }
  }, [isAuthenticated, accountAuthLoading]);

  // A deep-linked Wishlist may open from ?saved=1, but once dismissed that flag
  // must be removed so auth/session refreshes cannot reopen a closed panel.
  // Keep the URL in sync with user-driven panel dismissal, after auth has resolved.
  // Remove the deep-link flag only after the Wishlist has actually been opened
  // and then dismissed; the initial closed state is not a dismissal.
  // is removed while preserving unrelated query parameters and the URL hash.
  // The flag is removed only after the Wishlist has actually been opened and dismissed.
  useEffect(() => {
    if (accountAuthLoading || typeof window === "undefined") return;
    if (savedOpen) {
      savedWasOpenRef.current = true;
      return;
    }
    if (!savedWasOpenRef.current) return;

    const url = new URL(window.location.href);
    if (url.searchParams.get("saved") === "1") {
      url.searchParams.delete("saved");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    savedWasOpenRef.current = false;
  }, [accountAuthLoading, savedOpen]);
  useEffect(() => {
    if (!wishlistReady) return;
    try { window.localStorage.setItem("kejetia-market-saved-products", JSON.stringify(wishlist)); } catch { /* Saved items remain in this session. */ }
  }, [wishlist, wishlistReady]);
  useEffect(() => {
    if (!isAuthenticated) {
      setMessagesUnreadCount(0);
      return;
    }
    let active = true;
    const refreshMessagesUnreadCount = async () => {
      try {
        const response = await fetch("/api/messages", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) return;
        const data = await response.json();
        const unreadCount = Number.isFinite(Number(data.unreadCount))
          ? Math.max(0, Number(data.unreadCount))
          : Array.isArray(data.items)
            ? data.items.reduce((total: number, item: { unreadCount?: number }) => total + Math.max(0, Number(item.unreadCount) || 0), 0)
            : 0;
        if (active) setMessagesUnreadCount(unreadCount);
      } catch {
        // Keep the header usable if the inbox count cannot be refreshed.
      }
    };
    void refreshMessagesUnreadCount();
    window.addEventListener("focus", refreshMessagesUnreadCount);
    const refreshInterval = window.setInterval(refreshMessagesUnreadCount, 60000);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshMessagesUnreadCount);
      window.clearInterval(refreshInterval);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setNotificationsUnreadCount(0);
      return;
    }
    let active = true;
    const refreshNotificationsUnreadCount = async () => {
      try {
        const response = await fetch("/api/notifications", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) return;
        const data = await response.json();
        const unreadCount = Number(data?.unreadCount);
        if (active && Number.isFinite(unreadCount)) setNotificationsUnreadCount(Math.max(0, unreadCount));
      } catch {
        // Keep the navigation usable if unread counts cannot be refreshed.
      }
    };
    void refreshNotificationsUnreadCount();
    window.addEventListener("focus", refreshNotificationsUnreadCount);
    const refreshInterval = window.setInterval(refreshNotificationsUnreadCount, 60000);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshNotificationsUnreadCount);
      window.clearInterval(refreshInterval);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!notificationsOpen || !isAuthenticated) return;
    let cancelled = false;
    setNotificationsLoading(true);
    setNotificationsError("");
    fetch("/api/notifications", { cache: "no-store", credentials: "same-origin" })
      .then(async response => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error("Notifications could not be loaded.");
        if (!payload || typeof payload !== "object") throw new Error("Unexpected notification response.");
        const data = payload as { items?: unknown; unreadCount?: unknown; nextCursor?: unknown };
        if (!Array.isArray(data.items)) throw new Error("Unexpected notification response.");
        if (cancelled) return;
        setNotifications(data.items.filter((item): item is { _id: string; title?: string; message?: string; body?: string; type?: string; read?: boolean; createdAt?: string | Date; link?: string } =>
          Boolean(item && typeof item === "object" && typeof (item as { _id?: unknown })._id === "string")
        ));
        setNotificationsUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
        setNotificationsNextCursor(typeof data.nextCursor === "string" ? data.nextCursor : null);
      })
      .catch(error => { if (!cancelled) setNotificationsError(error instanceof Error ? error.message : "Notifications could not be loaded."); })
      .finally(() => { if (!cancelled) setNotificationsLoading(false); });
    return () => { cancelled = true; };
  }, [notificationsOpen, isAuthenticated]);

  async function loadMoreNotifications() {
    if (!notificationsNextCursor || notificationsLoading) return;
    setNotificationsLoading(true);
    setNotificationsError("");
    try {
      const response = await fetch("/api/notifications?cursor=" + encodeURIComponent(notificationsNextCursor), { cache: "no-store", credentials: "same-origin" });
      const payload: unknown = await response.json();
      if (!response.ok || !payload || typeof payload !== "object") throw new Error("More notifications could not be loaded.");
      const data = payload as { items?: unknown; unreadCount?: unknown; nextCursor?: unknown };
      if (!Array.isArray(data.items)) throw new Error("Unexpected notification response.");
      type NotificationItem = { _id: string; title?: string; message?: string; body?: string; type?: string; read?: boolean; createdAt?: string | Date; link?: string };
      const pageItems: unknown[] = data.items;
      const validItems = pageItems.filter((item): item is NotificationItem =>
        Boolean(item && typeof item === "object" && typeof (item as { _id?: unknown })._id === "string")
      );
      setNotifications(current => {
        const seen = new Set(current.map(item => item._id));
        const additions = validItems.filter(item => !seen.has(item._id));
        return [...current, ...additions];
      });
      if (typeof data.unreadCount === "number") setNotificationsUnreadCount(data.unreadCount);
      setNotificationsNextCursor(typeof data.nextCursor === "string" ? data.nextCursor : null);
    } catch (error) {
      setNotificationsError(error instanceof Error ? error.message : "More notifications could not be loaded.");
    } finally {
      setNotificationsLoading(false);
    }
  }

  async function markNotificationRead(id: string) {
    const item = notifications.find(notification => notification._id === id);
    if (!item || item.read === true) return;
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ ids: [id] })
      });
      if (!response.ok) return;
      setNotifications(current => current.map(notification => notification._id === id ? { ...notification, read: true } : notification));
      setNotificationsUnreadCount(count => Math.max(0, count - 1));
    } catch { /* Keep the notification unread if marking it read fails. */ }
  }

  const promoProducts = useMemo(() => {
    const unique = new Map(catalogue.map((product) => [product.id, product]));
    return Array.from(unique.values()).filter((product) => product.image);
  }, [catalogue]);

  useEffect(() => {
    if (!promoProducts.length) {
      setPromoOrder([]);
      setPromoIndex(0);
      return;
    }
    const ids = promoProducts.map((product) => product.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setPromoOrder(ids);
    setPromoIndex(0);
  }, [promoProducts]);

  const orderedPromoProducts = useMemo(() => {
    const ids = promoOrder.length ? promoOrder : promoProducts.map((product) => product.id);
    return ids
      .map((id) => promoProducts.find((product) => product.id === id))
      .filter((product): product is (typeof promoProducts)[number] => Boolean(product));
  }, [promoProducts, promoOrder]);

  useEffect(() => {
    if (orderedPromoProducts.length < 2) return;
    const stage = document.querySelector<HTMLElement>(".promo-ad-stage");
    if (!stage) return;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionPreference.matches) return;

    let visible = false;
    let timer: number | undefined;
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };
    const start = () => {
      if (!visible || document.visibilityState !== "visible" || motionPreference.matches || timer !== undefined) return;
      timer = window.setInterval(() => {
        const nextIndex = (promoIndex + 1) % orderedPromoProducts.length;
        const slide = stage.querySelector<HTMLElement>(`[data-promo-index="${nextIndex}"]`);
        if (slide) {
          stage.scrollTo({
            left: slide.offsetLeft - (stage.clientWidth - slide.clientWidth) / 2,
            behavior: "auto"
          });
        }
        setPromoIndex(nextIndex);
      }, 5200);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) start();
      else stop();
    }, { threshold: 0.01 });
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") start();
      else stop();
    };
    observer.observe(stage);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [orderedPromoProducts, promoIndex]);

  useEffect(() => {
    const stage = document.querySelector<HTMLElement>(".promo-ad-stage");
    const firstSlide = stage?.querySelector<HTMLElement>('[data-promo-index="0"]');
    if (stage && firstSlide) {
      stage.scrollTo({
        left: firstSlide.offsetLeft - (stage.clientWidth - firstSlide.clientWidth) / 2,
        behavior: "auto"
      });
    }
  }, [orderedPromoProducts]);

  async function loadMoreProducts() {
    if (catalogueLoadingMore || !catalogueHasMore) return;
    setCatalogueLoadingMore(true);
    try {
      const params = new URLSearchParams(catalogueParams);
      params.set("limit", "24");
      params.set("offset", String(catalogueOffset));
      const response = await fetch(`/api/products?${params.toString()}`, { cache: "no-store" });
      const payload = await response.json().catch(() => ({})) as CatalogueApiPayload;
      if (!response.ok) throw new Error("More products are temporarily unavailable.");
      const items = mapCatalogueItems(payload.items);
      const rawCount = Array.isArray(payload.items) ? payload.items.length : items.length;
      setCatalogue((current) => {
        const knownIds = new Set(current.map((product) => product.id));
        return [...current, ...items.filter((product) => !knownIds.has(product.id))];
      });
      setCatalogueOffset(typeof payload.pagination?.nextOffset === "number" ? payload.pagination.nextOffset : catalogueOffset + rawCount);
      setCatalogueHasMore(payload.pagination?.hasMore === true);
      if (typeof payload.pagination?.total === "number" && Number.isFinite(payload.pagination.total)) setCatalogueTotal(Math.max(0, payload.pagination.total));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "More products are temporarily unavailable.");
    } finally {
      setCatalogueLoadingMore(false);
    }
  }

  async function runVisualSearch(file?: File) {
    if (!file) return;
    setSearchResultsVisible(true);
    if (!file.type.startsWith("image/") || file.size > 15 * 1024 * 1024) {
      setNotice("Choose an image file up to 15 MB.");
      return;
    }
    setVisualSearchLoading(true);
    setVisualMatches(null);
    setNotice("");
    try {
      const body = new FormData();
      body.append("image", file);
      body.append("language", language);
      const response = await fetch("/api/products/image-search", { method: "POST", body });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Image search is temporarily unavailable.");
      const items = Array.isArray(payload.items) ? payload.items : [];
      const mapped: MarketplaceProduct[] = items.map((item: Record<string, unknown>) => ({
        id: String(item._id || item.id || ""),
        name: String(item.name || "Product"),
        category: String(item.category || "General"),
        price: Number(item.price || 0),
        rating: Number(item.rating || 0),
        reviews: Number(item.reviews || 0),
        image: String(item.image || (Array.isArray(item.images) ? item.images[0] : "") || "/assets/product-image-placeholder.svg"),
        seller: String(item.sellerName || item.seller || "Marketplace vendor"),
        storeName: String(item.sellerStoreName || ""),
        businessType: String(item.sellerBusinessType || ""),
        brand: typeof item.brand === "string" ? item.brand : undefined,
        previousPrice: typeof item.previousPrice === "number" ? item.previousPrice : undefined,
        discountPercent: typeof item.discountPercent === "number" ? item.discountPercent : undefined,
        description: typeof item.description === "string" ? item.description : undefined,
        images: Array.isArray(item.images) ? item.images.filter((v): v is string => typeof v === "string").slice(0, 5) : undefined,
        stock: typeof item.stock === "number" ? item.stock : undefined,

        badge: typeof item.badge === "string" ? item.badge : undefined
      }));
      setVisualMatches(mapped);
      setSearch("");
      setActiveCategory("All");
      setActiveBusinessType("");
      setActiveBrand("");
      setMinPrice("");
      setMaxPrice("");
      setSort("featured");
      document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" });
      setNotice(mapped.length ? `Visual search found ${mapped.length} similar product(s).` : "No similar products found. Try another photo.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Image search is temporarily unavailable.");
    } finally {
      setVisualSearchLoading(false);
      if (imageSearchInputRef.current) imageSearchInputRef.current.value = "";
    }
  }


  async function speakAssistantReply(text: string, selectedLanguage: Language) {
    const cleanText = text.trim().slice(0, 1400);
    if (!cleanText) return;
    setAssistantSpeechBusy(true);
    setNotice("");
    playAssistantAudioOnReadyRef.current = true;
    try {
      const response = await fetch("/api/search/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleanText, language: selectedLanguage })
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Spoken reply is not available right now.");
      }
      const audioBlob = await response.blob();
      if (!audioBlob.size) throw new Error("No audio was returned. You can still read the answer.");
      const audioUrl = URL.createObjectURL(audioBlob);
      setAssistantAudioUrl(audioUrl);
    } catch {
      playAssistantAudioOnReadyRef.current = false;
      setAssistantAudioUrl("");
      setNotice(
        selectedLanguage === "fr"
          ? "La réponse est prête, mais la voix de Kejetia AI est temporairement indisponible. Vous pouvez lire le texte ou réessayer."
          : selectedLanguage === "tw"
            ? "Mmuaeɛ no ayɛ krado, nanso Kejetia AI nne no nni hɔ seesei. Kenkan mmuaeɛ no anaa san sɔ bio."
            : "The answer is ready, but Kejetia AI voice is temporarily unavailable. Read the text or try speaking it again."
      );
    } finally {
      setAssistantSpeechBusy(false);
    }
  }

  async function askAssistant(query: string = search) {
    const cleanQuery = query.trim();
    if (cleanQuery.length < 2) {
      setNotice(language === "fr" ? "Saisissez une question pour l’assistant." : language === "tw" ? "Kyerɛw asɛmmisa anaa abisadeɛ bi ma AI boafoɔ no." : "Enter a question or request for the AI assistant.");
      return;
    }
    const selectedLanguage = language;
    setAssistantQuestion(cleanQuery);
    setAssistantOpen(true);
    setAssistantAnswer("");
    setAssistantAnswerLanguage(selectedLanguage);
    setAssistantAudioUrl("");
    setAssistantBusy(true);
    setNotice("");
    window.setTimeout(() => document.getElementById("kejetia-ai-assistant")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    try {
      const response = await fetch("/api/search/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: cleanQuery, language: selectedLanguage, history: assistantHistory.slice(-6) })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Kejetia AI could not answer right now.");
      const answer = typeof payload.answer === "string" ? payload.answer.trim() : "";
      if (!answer) throw new Error("Kejetia AI returned an empty answer. Please try again.");
      setAssistantAnswer(answer);
      setAssistantHistory(current => [...current, { role: "user" as const, text: cleanQuery }, { role: "assistant" as const, text: answer }].slice(-8));
      if (assistantAutoSpeak) void speakAssistantReply(answer, selectedLanguage);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Kejetia AI could not answer right now.");
    } finally {
      setAssistantBusy(false);
    }
  }

  async function startOrStopVoiceSearch(assistantConversation = false) {
    if (voiceRecorderRef.current && voiceListening) {
      voiceRecorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice("Voice search needs a browser that supports microphone recording.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      recorder.ondataavailable = event => { if (event.data.size) voiceChunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        voiceRecorderRef.current = null;
        setVoiceListening(false);
        const audio = new Blob(voiceChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!audio.size) {
          setNotice("No speech was recorded. Please try again.");
          return;
        }
        setVoiceTranscribing(true);
        try {
          const body = new FormData();
          body.append("audio", audio, "search-voice.webm");
          body.append("language", language);
          const response = await fetch("/api/search/voice", { method: "POST", body });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(payload.error || "Voice transcription is unavailable.");
          const transcript = typeof payload.text === "string" ? payload.text.trim() : "";
          if (!transcript) throw new Error("No words were recognized. Try speaking clearly and again.");
          setVisualMatches(null);
          setSearch(transcript);
          if (assistantConversation || shouldAskAssistant(transcript, language)) {
            void askAssistant(transcript);
          } else {
            setNotice(language === "tw" ? "Asante Twi voice search transcribed. Review the words and search." : language === "fr" ? "Recherche vocale transcrite. Relisez puis lancez la recherche." : "Voice search transcribed. Review the words and search.");
          }
        } catch (error) {
          setNotice(error instanceof Error ? error.message : "Voice transcription is unavailable.");
        } finally {
          setVoiceTranscribing(false);
        }
      };
      voiceRecorderRef.current = recorder;
      recorder.start();
      setVoiceListening(true);
      setNotice(language === "tw" ? "Listening for Asante Twi… Tap the microphone again to finish." : language === "fr" ? "Listening in French… Tap the microphone again to finish." : "Listening in English… Tap the microphone again to finish.");
    } catch {
      setNotice("Microphone access was blocked. Allow microphone permission and try again.");
    }
  }

  function toggleWishlist(id: string) {
    if (!isAuthenticated) {
      window.location.assign("/account?returnTo=%2F%3Fsaved%3D1&authReason=saved");
      return;
    }
    setWishlist((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  const megaMenuTileLabels = MEGA_MENU_SUBCATEGORY_LABELS[megaMenuActiveCategory] || MEGA_MENU_SUBCATEGORY_LABELS.Featured;
  const megaMenuTiles = megaMenuTileLabels.map((label, index) => {
    const normalizedLabel = label.toLowerCase();
    const searchTokens = normalizedLabel
      .replace(/[^a-z0-9]+/g, " ")
      .split(/\s+/)
      .filter((token) => token.length > 3 && !["with", "from", "products", "accessories", "essentials", "items", "favourites", "favorites"].includes(token));
    const bestProduct = catalogue
      .map((product) => {
        const searchable = [product.name, product.category, product.brand || "", product.storeName || "", product.description || ""].join(" ").toLowerCase();
        return { product, score: searchTokens.reduce((score, token) => score + (searchable.includes(token) ? 1 : 0), 0) };
      })
      .sort((left, right) => right.score - left.score)[0];
    const neededScore = searchTokens.length > 1 ? 2 : 1;
    const hintedImage = MEGA_MENU_IMAGE_HINTS.find((hint) => hint.keywords.some((keyword) => normalizedLabel.includes(keyword)));
    const image = bestProduct && bestProduct.score >= neededScore && bestProduct.product.image
      ? bestProduct.product.image
      : hintedImage?.src || MEGA_MENU_DEFAULT_IMAGES[index % MEGA_MENU_DEFAULT_IMAGES.length];
    return { label, image };
  });

  const applyMegaMenuSelection = (query: string, category: string) => {
    setSearch(query);
    setVisualMatches(null);
    setActiveCategory(category);
    setSearchResultsVisible(true);
    refreshCatalogueWithFilters({}, query, category, activeBusinessType);
    setMegaMenuOpen(false);
    pinnedDropdownsRef.current.delete("megaCategories");
    setCategoryMenuOpen(false);
    pinnedDropdownsRef.current.delete("categories");
    setMegaMenuOpen(false); pinnedDropdownsRef.current.delete("megaCategories");
    setCategoryMenuOpen(false); pinnedDropdownsRef.current.delete("categories");
    window.requestAnimationFrame(() => document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <main className={`storefront-rebuild-v1${searchResultsVisible ? " storefront-search-active" : ""}`}>
      {(() => {
        const liveTopStripAds = activeAdCampaigns.filter(c => c.placement === "top_strip" && (c.creativeText.trim() || /\.gif(?:[?#]|$)/i.test(c.creativeUrl)));
        const liveSpotlightAds = activeAdCampaigns.filter(c => c.placement === "homepage_spotlight" && c.creativeUrl);
        const livePremiumAds = activeAdCampaigns.filter(c => ["festival_takeover", "brand_store"].includes(c.placement) && c.creativeUrl);
        const liveSponsoredProductAds = activeAdCampaigns.filter(c => ["sponsored_product", "category_feature"].includes(c.placement) && c.creativeUrl);
        const liveCouponAds = activeAdCampaigns.filter(c => c.placement === "deals_coupon" && (c.creativeText.trim() || c.creativeUrl));
        const liveVideoAds = activeAdCampaigns.filter(c => c.placement === "dedicated_video" && /\.(mp4|webm)(?:[?#]|$)/i.test(c.creativeUrl));
        const liveHomeAdCount = liveTopStripAds.length + liveSpotlightAds.length + livePremiumAds.length + liveSponsoredProductAds.length + liveCouponAds.length + liveVideoAds.length;
        const safeAdDestination = (url: string) => {
          try {
            const parsed = new URL(url);
            return ["https:", "http:"].includes(parsed.protocol) ? parsed.toString() : "/advertise";
          } catch { return "/advertise"; }
        };
        if (liveHomeAdCount === 0) return null;
        return <section className="kejetia-live-ad-campaigns" aria-label="Sponsored campaigns">
          {liveTopStripAds.length > 0 && <div className="campaign-announcement-strip" aria-label="Sponsored announcements">
            <span className="campaign-announcement-tag">Sponsored</span>
            <div className="campaign-announcement-track">
              {liveTopStripAds.map(ad => <AdvertisingTrackedLink key={ad.id} href={safeAdDestination(ad.destinationUrl)} campaignId={ad.id}>{ad.creativeText}{/\.gif(?:[?#]|$)/i.test(ad.creativeUrl) && <Image src={ad.creativeUrl} alt={ad.name} width={96} height={26} unoptimized style={{ width: 96, height: 26, objectFit: "contain", verticalAlign: "middle" }} />}</AdvertisingTrackedLink>)}
            </div>
          </div>}
          {liveSpotlightAds.length > 0 && <section className="campaign-premium-deals" aria-label="Sponsored homepage campaigns">
            <div className="campaign-section-heading campaign-premium-heading">
              <div className="campaign-premium-title-group"><h2><Megaphone size={22} /> Sponsored campaigns</h2><p className="campaign-premium-subtitle">Approved promotions from Kejetia advertisers.</p></div>
              <Link className="campaign-advertise-brand-cta" href="/advertise"><Megaphone size={19} /> Advertise your brand <ArrowRight size={18} /></Link>
            </div>
            <div className="campaign-premium-grid campaign-premium-reference-grid" aria-label="Sponsored homepage placements">
              {liveSpotlightAds.map(ad => <AdvertisingTrackedLink key={ad.id} href={safeAdDestination(ad.destinationUrl)} campaignId={ad.id} className="campaign-premium-tile">
                <Image src={ad.creativeUrl} alt={ad.name} fill sizes="(max-width: 760px) 100vw, 50vw" unoptimized />
                <span className="campaign-image-shade" />
                <span className="campaign-premium-copy"><small>Sponsored</small><strong>{ad.name}</strong>{ad.creativeText ? <span>{ad.creativeText}</span> : null}<span className="campaign-premium-discover">Learn more <ArrowRight size={14} /></span></span>
                <span className="campaign-ad-tag">Ad</span>
              </AdvertisingTrackedLink>)}
            </div>
          </section>}
          {livePremiumAds.length > 0 && <section className="campaign-premium-deals" aria-label="Sponsored brand features">
            <div className="campaign-section-heading campaign-premium-heading"><div className="campaign-premium-title-group"><h2><Crown size={22} /> Featured brands <span>Sponsored</span></h2></div></div>
            <div className="campaign-premium-grid campaign-premium-reference-grid" aria-label="Sponsored brand placements">
              {livePremiumAds.map(ad => <AdvertisingTrackedLink key={ad.id} href={safeAdDestination(ad.destinationUrl)} campaignId={ad.id} className="campaign-premium-tile">
                <Image src={ad.creativeUrl} alt={ad.name} fill sizes="(max-width: 760px) 100vw, 50vw" unoptimized />
                <span className="campaign-image-shade" />
                <span className="campaign-premium-copy"><small><Crown size={13} /> Sponsored brand</small><strong>{ad.name}</strong>{ad.creativeText ? <span>{ad.creativeText}</span> : null}<span className="campaign-premium-discover">{t("discoverMore")} <ArrowRight size={14} /></span></span>
                <span className="campaign-ad-tag">Ad</span>
              </AdvertisingTrackedLink>)}
            </div>
          </section>}
          {liveSponsoredProductAds.length > 0 && <section className="campaign-premium-deals" aria-label="Sponsored products and category features">
            <div className="campaign-section-heading campaign-premium-heading"><div className="campaign-premium-title-group"><h2><Megaphone size={22} /> Promoted products <span>Sponsored</span></h2></div></div>
            <div className="campaign-premium-grid campaign-premium-reference-grid">
              {liveSponsoredProductAds.map(ad => <AdvertisingTrackedLink key={ad.id} href={safeAdDestination(ad.destinationUrl)} campaignId={ad.id} className="campaign-premium-tile">
                <Image src={ad.creativeUrl} alt={ad.name} fill sizes="(max-width: 760px) 100vw, 50vw" unoptimized />
                <span className="campaign-image-shade" />
                <span className="campaign-premium-copy"><small>{ad.placement === "category_feature" ? "Featured category" : "Sponsored product"}</small><strong>{ad.name}</strong>{ad.creativeText ? <span>{ad.creativeText}</span> : null}<span className="campaign-premium-discover">{t("discoverMore")} <ArrowRight size={14} /></span></span>
                <span className="campaign-ad-tag">Ad</span>
              </AdvertisingTrackedLink>)}
            </div>
          </section>}
          {liveCouponAds.length > 0 && <section className="campaign-deal-tiles container" aria-label="Sponsored deals and coupons">
            {liveCouponAds.map(ad => <AdvertisingTrackedLink key={ad.id} href={safeAdDestination(ad.destinationUrl)} campaignId={ad.id} className="campaign-deal-tile campaign-deal-flash">
              <span className="campaign-deal-icon">%</span><strong>{ad.name}</strong><small>{ad.creativeText || "Sponsored offer"}</small><span className="campaign-deal-cta">View offer <ArrowRight size={14} /></span><span className="campaign-ad-tag">Ad</span>
            </AdvertisingTrackedLink>)}
          </section>}
          {liveVideoAds.length > 0 && <section className="campaign-video-section" aria-label="Sponsored video campaigns">
            <div className="campaign-section-heading"><h2><span className="campaign-video-icon">▶</span> Sponsored videos <span>Ad</span></h2></div>
            <div className="campaign-video-layout">
              {liveVideoAds.map(ad => <div className="campaign-video-feature" key={ad.id}>
                <video src={ad.creativeUrl} className="campaign-video-player" muted playsInline controls preload="metadata" aria-label={ad.name} onLoadedMetadata={event => { if (Number.isFinite(event.currentTarget.duration) && event.currentTarget.duration > 15) event.currentTarget.currentTime = 15; }} onTimeUpdate={event => { if (event.currentTarget.currentTime >= 15) event.currentTarget.pause(); }} />
                <div className="campaign-video-feature-meta"><div><strong>{ad.name}</strong><span className="campaign-ad-tag">Sponsored</span></div><AdvertisingTrackedLink href={safeAdDestination(ad.destinationUrl)} campaignId={ad.id} className="campaign-video-visit">Visit advertiser <ArrowRight size={14} /></AdvertisingTrackedLink></div>
              </div>)}
            </div>
          </section>}

        </section>;
      })()}

      {false && (
        <VisitorSignInPrompt sessionState={accountAuthLoading ? "checking" : isAuthenticated ? "signed-in" : "signed-out"} privilegedSessionState={superAdminSessionState} />
      )}


      <header className="header">
        <div className="market-announcement-carousel" role="region" aria-label="Kejetia Online Mall announcements and marketplace services">
          <div className="market-announcement-lane market-announcement-lane-primary" aria-label="Marketplace announcements">
            <div className="market-announcement-track">
              <div className="market-announcement-marquee-track">
                {HEADER_ANNOUNCEMENT_GROUPS.flatMap((group) => group).map((item, index) => <Link
                  key={`primary-${index}-${item.title}`}
                  href={item.href}
                  className="market-announcement-promo"
                  onClick={(event) => {
                    if (item.href !== "#products") return;
                    event.preventDefault();
                    setSearchResultsVisible(true);
                    window.requestAnimationFrame(() => document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }));
                  }}
                >
                  <span className="market-announcement-promo-icon" aria-hidden="true">
                    {item.icon === "store" ? <Store size={14} strokeWidth={2} /> :
                      item.icon === "message" ? <MessageCircle size={14} strokeWidth={2} /> :
                      item.icon === "heart" ? <Heart size={14} strokeWidth={2} /> :
                      item.icon === "shield" ? <ShieldCheck size={14} strokeWidth={2} /> :
                      item.icon === "support" ? <Headphones size={14} strokeWidth={2} /> :
                      <Sparkles size={14} strokeWidth={2} />}
                  </span>
                  <span className="market-announcement-promo-copy">
                    <strong>{item.title}</strong><small>{item.detail}</small>
                  </span>
                  <span className="market-announcement-promo-arrow" aria-hidden="true">›</span>
                </Link>)}
                {HEADER_ANNOUNCEMENT_GROUPS.flatMap((group) => group).map((item, index) => <Link
                  key={`primary-duplicate-${index}-${item.title}`}
                  href={item.href}
                  className="market-announcement-promo market-announcement-promo-clone"
                  tabIndex={-1}
                  aria-hidden="true"
                  onClick={(event) => event.preventDefault()}
                >
                  <span className="market-announcement-promo-icon" aria-hidden="true">
                    {item.icon === "store" ? <Store size={14} strokeWidth={2} /> :
                      item.icon === "message" ? <MessageCircle size={14} strokeWidth={2} /> :
                      item.icon === "heart" ? <Heart size={14} strokeWidth={2} /> :
                      item.icon === "shield" ? <ShieldCheck size={14} strokeWidth={2} /> :
                      item.icon === "support" ? <Headphones size={14} strokeWidth={2} /> :
                      <Sparkles size={14} strokeWidth={2} />}
                  </span>
                  <span className="market-announcement-promo-copy">
                    <strong>{item.title}</strong><small>{item.detail}</small>
                  </span>
                  <span className="market-announcement-promo-arrow" aria-hidden="true">›</span>
                </Link>)}
              </div>
            </div>
          </div>
          <div className="market-announcement-lane market-announcement-lane-services" aria-label="Marketplace services">
            <div className="market-announcement-service-viewport">
              <div className="market-announcement-service-track">
                <div className="market-announcement-service-item">
                  <Store size={14} strokeWidth={2} aria-hidden="true" />
                  <strong>Sell on Kejetia</strong>
                  <span className="market-announcement-service-detail">List products · 1-month free trial</span>
                  <Link href="/seller/register" className="market-announcement-service-action">Start <ArrowRight size={11} aria-hidden="true" /></Link>
                </div>
                <div className="market-announcement-service-item">
                  <Building2 size={14} strokeWidth={2} aria-hidden="true" />
                  <strong>Find trusted business partners</strong>
                  <span className="market-announcement-service-detail">Discover brands, manufacturers, suppliers, wholesalers and retailers on Kejetia Online Mall.</span>
                  <button type="button" className="market-announcement-service-action" onClick={() => {
                    setSpotlightCollection("featured");
                    resetFilters();
                    setSearchResultsVisible(true);
                    setHeaderFiltersOpen(false);
                    pinnedDropdownsRef.current.delete("filters");
                    setLanguageMenuOpen(false);
                    pinnedDropdownsRef.current.delete("languageMenu");
                    setHeaderFiltersOpen(false); pinnedDropdownsRef.current.delete("filters");
                    setLanguageMenuOpen(false); pinnedDropdownsRef.current.delete("languageMenu");
                    window.requestAnimationFrame(() => document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }));
                  }}>Explore <ArrowRight size={11} aria-hidden="true" /></button>
                </div>
                <div className="market-announcement-service-item">
                  <Volume2 size={14} strokeWidth={2} aria-hidden="true" />
                  <strong>Kejetia AI</strong>
                  <span className="market-announcement-service-detail">Ask in Twi or find products from a picture.</span>
                  <button type="button" className="market-announcement-service-action" onClick={() => {
                    setLanguage("tw");
                    window.dispatchEvent(new CustomEvent("kejetia:language-change", { detail: "tw" }));
                    setAssistantAutoSpeak(true);
                    setAssistantQuestion("Mepa wo kyɛw, boa me ma menhu nneɛma wɔ Kejetia Market.");
                    setAssistantAnswer("");
                    setAssistantAnswerLanguage("tw");
                    setAssistantAudioUrl("");
                    setAssistantOpen(true);
                    window.requestAnimationFrame(() => document.getElementById("kejetia-ai-assistant")?.scrollIntoView({ behavior: "smooth", block: "start" }));
                  }}>Try Kejetia AI <ArrowRight size={11} aria-hidden="true" /></button>
                  <button type="button" className="market-announcement-service-action" onClick={() => imageSearchInputRef.current?.click()}><ImagePlus size={11} aria-hidden="true" /> Search by photo</button>
                </div>
                <div className="market-announcement-service-item">
                  <Megaphone size={14} strokeWidth={2} aria-hidden="true" />
                  <strong>Advertise with us</strong>
                  <span className="market-announcement-service-detail">Promote products · Reviewed campaigns</span>
                  <Link href="/advertiser/signup" className="market-announcement-service-action">Explore <ArrowRight size={11} aria-hidden="true" /></Link>
                </div>
                <div className="market-announcement-service-item market-announcement-service-clone" aria-hidden="true">
                  <Store size={14} strokeWidth={2} aria-hidden="true" /><strong>Sell on Kejetia</strong><span className="market-announcement-service-detail">List products · 1-month free trial</span><span className="market-announcement-service-action">Start <ArrowRight size={11} aria-hidden="true" /></span>
                </div>
                <div className="market-announcement-service-item market-announcement-service-clone" aria-hidden="true">
                  <Building2 size={14} strokeWidth={2} aria-hidden="true" /><strong>Find trusted business partners</strong><span className="market-announcement-service-detail">Discover brands, manufacturers, suppliers, wholesalers and retailers on Kejetia Online Mall.</span><span className="market-announcement-service-action">Explore <ArrowRight size={11} aria-hidden="true" /></span>
                </div>
                <div className="market-announcement-service-item market-announcement-service-clone" aria-hidden="true">
                  <Volume2 size={14} strokeWidth={2} aria-hidden="true" /><strong>Kejetia AI</strong><span className="market-announcement-service-detail">Ask in Twi or find products from a picture.</span><span className="market-announcement-service-action">Try Kejetia AI · Search by photo</span>
                </div>
                <div className="market-announcement-service-item market-announcement-service-clone" aria-hidden="true">
                  <Megaphone size={14} strokeWidth={2} aria-hidden="true" /><strong>Advertise with us</strong><span className="market-announcement-service-detail">Promote products · Reviewed campaigns</span><span className="market-announcement-service-action">Explore <ArrowRight size={11} aria-hidden="true" /></span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className={mobileMenu ? "container header-main workspace-menu-is-open" : "container header-main"}>
          <div className="workspace-menu-row">
            <button type="button" className="icon-button workspace-menu-toggle" aria-label={mobileMenu ? "Close workspace menu" : "Open workspace menu"} aria-expanded={mobileMenu} onClick={() => toggleDropdownByUser("workspace", mobileMenu, setMobileMenu)}><Menu size={24} strokeWidth={2.2} /></button>
            {mobileMenu && <div className="workspace-menu-panel" role="dialog" aria-label="Dashboard and workspace menu">
              <div className="workspace-menu-heading"><span className="section-kicker">KEJETIA WORKSPACE</span><button type="button" className="icon-button" aria-label="Close menu" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><X size={18}/></button></div>
              <Link href="/" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><ShoppingBag size={17}/> Home</Link>
              <Link href="/?saved=1" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Heart size={17}/> {t("savedItems")}</Link>
              <div className="workspace-menu-section-label">Explore marketplace</div>
              <a href="#products" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Search size={17}/> {t("todaysFinds")}</a>
              <a href="#deals" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Sparkles size={17}/> {t("deals")}</a>
              <a href="#products" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Store size={17}/> {t("localSellers")}</a>
              <a href="#products" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><PackageCheck size={17}/> {t("newArrivals")}</a>
              <Link href="/workspace" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><ShoppingBag size={17}/> Workspace overview</Link>
              <Link href="/settings" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><ShieldCheck size={17}/> Settings & security</Link>
              <Link href="/orders" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><PackageCheck size={17}/> Track my orders</Link>
              {(accountRole === "seller" || Boolean(sellerStatus)) && <Link href="/seller" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Store size={17}/> Vendor workspace</Link>}
              <Link href="/advertiser/signup" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Sparkles size={17}/> Advertise with us</Link>
              <Link href="/privacy" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><ShieldCheck size={17}/> Privacy policy</Link>
              <Link href="/terms" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><PackageCheck size={17}/> Terms & conditions</Link>
              
              
              <div className="workspace-menu-section-label">Customer support</div>
              <Link href="/help" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Headphones size={17}/> Support centre</Link>
              <Link href="/messages" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><MessageCircle size={17}/> Message support</Link>
              <Link href="/support/ai" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Sparkles size={17}/> Kejetia AI Chat Bot</Link>
              <a href="https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support" target="_blank" rel="noreferrer"><MessageCircle size={17}/> Chat on WhatsApp</a>
              <a href="mailto:support@kejetiaonlinemall.com"><Headphones size={17}/> Email support</a>
              <Link href="/legal/support-policy" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><ShieldCheck size={17}/> Safety & purchase guidance</Link>
              <Link href="/" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><ShoppingBag size={17}/> Home</Link>
              <Link href="/?saved=1" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><Heart size={17}/> {t("savedItems")}</Link>
              <div className="workspace-menu-section-label">Explore marketplace</div>
              <a href="#products" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><Search size={17}/> {t("todaysFinds")}</a>
              <a href="#deals" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><Sparkles size={17}/> {t("deals")}</a>
              <a href="#products" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><Store size={17}/> {t("localSellers")}</a>
              <a href="#products" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><PackageCheck size={17}/> {t("newArrivals")}</a>
              <Link href="/workspace" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><ShoppingBag size={17}/> Workspace overview</Link>
              <Link href="/settings" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><ShieldCheck size={17}/> Settings & security</Link>
              <Link href="/orders" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><PackageCheck size={17}/> Track my orders</Link>
              {(accountRole === "seller" || Boolean(sellerStatus)) && <Link href="/seller" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><Store size={17}/> Vendor workspace</Link>}
              <Link href="/advertiser/signup" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><Sparkles size={17}/> Advertise with us</Link>
              <Link href="/privacy" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><ShieldCheck size={17}/> Privacy policy</Link>
              <Link href="/terms" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><PackageCheck size={17}/> Terms & conditions</Link>
              
              
              <div className="workspace-menu-section-label">Customer support</div>
              <Link href="/help" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><Headphones size={17}/> Support centre</Link>
              <Link href="/messages" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><MessageCircle size={17}/> Message support</Link>
              <Link href="/support/ai" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><Sparkles size={17}/> Kejetia AI Chat Bot</Link>
              <a href="https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support" target="_blank" rel="noreferrer"><MessageCircle size={17}/> Chat on WhatsApp</a>
              <a href="mailto:support@kejetiaonlinemall.com"><Headphones size={17}/> Email support</a>
              <Link href="/legal/support-policy" onClick={() => closeDropdownByUser("workspace", setMobileMenu)}><ShieldCheck size={17}/> Safety & purchase guidance</Link>
            </div>}
          </div>
          <Link className="brand brand-logo-link brand-lockup-motion" href="/" aria-label="Kejetia Online Mall home">
            <Image
              className="kejetia-official-logo"
              src="/kejetia-market-logo-380.webp"
              alt="KEJETIA MARKET ONLINE SHOPPING MALL"
              width={380}
              height={127}
              sizes="(max-width: 380px) 120px, (max-width: 760px) 145px, 150px"
              unoptimized
              priority
            />
          </Link>
          <form className="search-bar" onSubmit={(event) => { event.preventDefault(); setSearchResultsVisible(true); if (search.trim()) void trackMarketplaceEvent("search"); setVisualMatches(null); if (shouldAskAssistant(search, language)) { void askAssistant(search); } else { setAssistantOpen(false); refreshCatalogueWithFilters(); window.requestAnimationFrame(() => document.getElementById("products")?.scrollIntoView({ behavior: "smooth" })); } }}>
            <input value={search} onChange={(event) => { setSearch(event.target.value); setVisualMatches(null); setSearchResultsVisible(false); }} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} />
            {search && <button className="clear-search" type="button" aria-label="Clear search" onClick={() => {setSearch("");setVisualMatches(null);setSearchResultsVisible(false);refreshCatalogueWithFilters({}, "", activeCategory, activeBusinessType);}}><X size={16} /></button>}
            <button type="button" className="search-tool-button" aria-label={voiceListening ? "Finish voice search" : "Start voice search"} title={voiceListening ? "Finish voice search" : `Voice search (${language === "tw" ? "Asante Twi" : language === "fr" ? "French" : "English"})`} disabled={voiceTranscribing} onClick={() => void startOrStopVoiceSearch()}>{voiceTranscribing ? <LoaderCircle size={18} className="search-spin" /> : <Mic size={18} fill={voiceListening ? "currentColor" : "none"} />}</button>
            <button type="button" className="search-tool-button" aria-label="Search by product image" title="Search by product image" disabled={visualSearchLoading} onClick={() => imageSearchInputRef.current?.click()}>{visualSearchLoading ? <LoaderCircle size={18} className="search-spin" /> : <ImagePlus size={18} />}</button>
            <input ref={imageSearchInputRef} className="visually-hidden" type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void runVisualSearch(file); }} aria-label="Upload a product photo to search" />
            <button type="button" className="search-tool-button search-ask-button" aria-label="Ask Kejetia AI" title="Ask Kejetia AI" onClick={() => void askAssistant(search)}><Sparkles size={18} /><span className="search-ask-label">{language === "tw" ? "AI Boafo" : language === "fr" ? "Assistant IA" : "Ask AI"}</span></button>
            <button type="submit" className="search-submit-icon" aria-label={t("search")} title={t("search")}><Search size={19} strokeWidth={2.4} /></button>

          </form>
          <div className="header-filter-wrap">
            <button type="button" className="header-filter-button" aria-label="Open product filters" aria-expanded={headerFiltersOpen} onClick={() => toggleDropdownByUser("filters", headerFiltersOpen, setHeaderFiltersOpen)}><SlidersHorizontal size={17}/><span>Filter</span></button>
            {headerFiltersOpen && <div className="header-filter-panel" role="dialog" aria-label="Product filters">
              <div className="header-filter-panel-heading"><strong>{t("filterProducts")}</strong><button type="button" aria-label="Close product filters" onClick={() => closeDropdownByUser("filters", setHeaderFiltersOpen)}><X size={16}/></button></div>
              <label htmlFor="header-filter-category">{t("category")}<select id="header-filter-category" value={activeCategory} onChange={event => { const value = event.target.value; setActiveCategory(value); refreshCatalogueWithFilters({}, search, value, activeBusinessType); }}><option value="All">{t("allCategoriesOption")}</option>{categories.map(category => <option key={category.name} value={category.name}>{categoryName(category.name)}</option>)}</select></label>
              <label htmlFor="header-filter-brand">{t("brand")}<select id="header-filter-brand" value={activeBrand} onChange={event => setActiveBrand(event.target.value)}><option value="">{t("allBrands")}</option>{availableBrands.map(brand => <option key={brand} value={brand}>{brand}</option>)}</select></label>
              <label htmlFor="header-filter-business-type">{t("vendorType")}<select id="header-filter-business-type" value={activeBusinessType} onChange={(event) => { const value = event.target.value; setActiveBusinessType(value); refreshCatalogueWithFilters({}, search, activeCategory, value); }}><option value="">{t("allBusinessTypes")}</option><option value="retail">{t("retail")}</option><option value="wholesale">{t("wholesale")}</option><option value="suppliers">{t("suppliers")}</option><option value="manufacturers">{t("manufacturers")}</option></select></label>
              <div className="filter-price-range"><span>{t("priceRange")}</span><div><input aria-label={t("minimumPrice")} type="number" min="0" inputMode="decimal" placeholder={t("priceMinShort")} value={minPrice} onChange={event => setMinPrice(event.target.value)} /><input aria-label={t("maximumPrice")} type="number" min="0" inputMode="decimal" placeholder={t("priceMaxShort")} value={maxPrice} onChange={event => setMaxPrice(event.target.value)} /></div></div>
              <label htmlFor="header-filter-rating">{t("minimumRating")}<select id="header-filter-rating" value={minRating} onChange={event => setMinRating(event.target.value)}><option value="">{t("anyRating")}</option><option value="4">{t("stars4")}</option><option value="3">{t("stars3")}</option><option value="2">{t("stars2")}</option></select></label>
              <label htmlFor="header-filter-stock">{t("availability")}<select id="header-filter-stock" value={stockStatus} onChange={event => setStockStatus(event.target.value)}><option value="">{t("allAvailability")}</option><option value="in-stock">{t("inStock")}</option><option value="sold-out">{t("soldOut")}</option></select></label>
              <label className="filter-deals-toggle"><input type="checkbox" checked={dealsOnly} onChange={event => setDealsOnly(event.target.checked)} /> {t("discountedOnly")}</label>
              <label htmlFor="header-sort-products">{t("sortProducts")}<select id="header-sort-products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">{t("featured")}</option><option value="rating">{t("topRated")}</option><option value="price-low">{t("priceLow")}</option><option value="price-high">{t("priceHigh")}</option></select></label>
              <button type="button" className="button button-primary" onClick={() => { if (refreshCatalogueWithFilters()) { setSearchResultsVisible(true); closeDropdownByUser("filters", setHeaderFiltersOpen); window.requestAnimationFrame(() => document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" })); } }}>{t("applyFilters")}</button>
              <button type="button" className="header-filter-reset" onClick={resetFilters}>{t("clearFilters")}</button>
            </div>}
          </div>
          <div className="header-actions">
              <div className="storefront-language-wrap">
                <button type="button" className="storefront-language-button" aria-label={t("chooseLanguage") + " · Ghana"} title={t("chooseLanguage")} aria-haspopup="menu" aria-expanded={languageMenuOpen} onClick={() => toggleDropdownByUser("languageMenu", languageMenuOpen, setLanguageMenuOpen)}>
                  <span className="storefront-country-flag" role="img" aria-label="Ghana flag" title="Ghana"><span className="storefront-country-flag-star" aria-hidden="true">★</span></span>
                  <Globe size={16} aria-hidden="true" />
                  <span className="storefront-language-full">{language === "tw" ? "Asante Twi" : language === "fr" ? "Français" : "English"}</span>
                  <span className="storefront-language-short">{language === "tw" ? "TW" : language === "fr" ? "FR" : "EN"}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
                {languageMenuOpen && <div className="storefront-language-menu" role="menu" aria-label="Choose language">
                  <button type="button" role="menuitemradio" aria-checked={language === "en"} className={language === "en" ? "is-selected" : ""} onClick={() => { setLanguage("en"); closeDropdownByUser("languageMenu", setLanguageMenuOpen); window.dispatchEvent(new CustomEvent("kejetia:language-change", { detail: "en" })); }}>English <span aria-hidden="true">{language === "en" ? "✓" : ""}</span></button>
                  <button type="button" role="menuitemradio" aria-checked={language === "tw"} className={language === "tw" ? "is-selected" : ""} onClick={() => { setLanguage("tw"); closeDropdownByUser("languageMenu", setLanguageMenuOpen); window.dispatchEvent(new CustomEvent("kejetia:language-change", { detail: "tw" })); }}>Asante Twi <span aria-hidden="true">{language === "tw" ? "✓" : ""}</span></button>
                  <button type="button" role="menuitemradio" aria-checked={language === "fr"} className={language === "fr" ? "is-selected" : ""} onClick={() => { setLanguage("fr"); closeDropdownByUser("languageMenu", setLanguageMenuOpen); window.dispatchEvent(new CustomEvent("kejetia:language-change", { detail: "fr" })); }}>Français <span aria-hidden="true">{language === "fr" ? "✓" : ""}</span></button>
                </div>}
              </div>
            <Link
              href={isAuthenticated ? "/messages" : "/account?returnTo=%2Fmessages"}
              className="header-action messages-header-action"
              aria-label={messagesUnreadCount > 0 ? `Messages, ${messagesUnreadCount} unread` : "Messages"}
              title="Messages"
            >
              <span className="messages-head-icon"><MessageCircle />{messagesUnreadCount > 0 && <i>{messagesUnreadCount > 99 ? "99+" : messagesUnreadCount}</i>}</span>
              <span>Messages</span>
            </Link>
            <div className="notification-wrap"><button type="button" className="header-action notification-trigger" aria-label={t("notifications")} aria-expanded={notificationsOpen} onClick={() => { if (!isAuthenticated) { window.location.assign("/account?returnTo=%2F%3Fnotifications%3D1&authReason=notifications"); return; } setNotificationsOpen(v => !v); }}><Bell /><span>{t("notifications")}</span></button>{notificationsOpen && <div className="notification-panel" role="dialog" aria-label={t("notifications")}><div className="notification-panel-heading"><strong>Notifications{notificationsUnreadCount > 0 ? ` (${notificationsUnreadCount} unread)` : ""}</strong><button type="button" aria-label="Close notifications" onClick={() => setNotificationsOpen(false)}><X size={17}/></button></div>{notificationsLoading && notifications.length === 0 && <p className="notification-panel-footer">{t("loadingNotifications")}</p>}{notificationsError && <p className="notification-panel-footer" role="alert">{notificationsError}</p>}{!notificationsLoading && !notificationsError && notifications.length === 0 && <p className="notification-panel-footer">{t("caughtUp")}</p>}{notifications.map(notification => <div className="notification-item" key={notification._id}><span className={notification.read === true ? "notification-dot system-dot" : "notification-dot"}/><div><strong>{notification.title || notification.type || "Kejetia Online Mall update"}</strong><p>{notification.message || notification.body || "You have a new notification."}</p>{notification.createdAt && <small>{new Date(String(notification.createdAt)).toLocaleString()}</small>}{notification.link && notification.link.startsWith("/") && <p><Link href={notification.link} onClick={() => setNotificationsOpen(false)}>View details</Link></p>}{notification.read !== true && <button type="button" className="notification-mark-read" onClick={() => void markNotificationRead(notification._id)}>Mark as read</button>}</div></div>)}{notificationsNextCursor && <div className="notification-panel-footer"><button type="button" onClick={() => void loadMoreNotifications()} disabled={notificationsLoading}>{notificationsLoading ? t("loadingNotifications") : t("loadOlder")}</button></div>}</div>}</div>
            <div className="saved-wrap">
              <button type="button" className="header-action wishlist-head" aria-label={`Wishlist${wishlist.length ? `, ${wishlist.length} saved` : ""}`} aria-expanded={savedOpen} onClick={() => { if (!isAuthenticated) { window.location.assign("/account?returnTo=%2F%3Fsaved%3D1&authReason=saved"); return; } toggleDropdownByUser("wishlistMenu", savedOpen, setSavedOpen); setNotificationsOpen(false); setHeaderFiltersOpen(false); pinnedDropdownsRef.current.delete("filters"); }}>
                <span className="saved-head-icon"><Heart fill={wishlist.length ? "currentColor" : "none"}/>{wishlist.length > 0 && <i>{wishlist.length > 99 ? "99+" : wishlist.length}</i>}</span><span className="wishlist-action-label">Wishlist</span>
              </button>
              {savedOpen && <div className="saved-panel" role="dialog" aria-label={t("savedItems")}>
                <div className="saved-panel-heading"><strong>{t("savedItems")} ({wishlist.length})</strong><button type="button" aria-label={t("savedItems")} onClick={() => closeDropdownByUser("wishlistMenu", setSavedOpen)}><X size={16}/></button></div>
                {wishlist.length === 0 ? <div className="saved-empty"><Heart size={28}/><strong>{t("noSaved")}</strong><p>{t("tapHeart")}</p><button type="button" onClick={() => {closeDropdownByUser("wishlistMenu", setSavedOpen);document.getElementById("products")?.scrollIntoView({behavior:"smooth",block:"start"});}}>{t("exploreProducts")}</button></div> : <div className="saved-items-list">{wishlist.map(id => {const product=catalogue.find(item=>item.id===id); if(!product)return null; return <div className="saved-product" key={id}><button type="button" className="saved-product-main" onClick={()=>{setSelectedProduct(product);setActivePhoto(0);setSelectedSize("");setSelectedColor("");setSavedOpen(false);pinnedDropdownsRef.current.delete("wishlistMenu");}}><MarketplaceImage src={product.image} alt={product.name}/><span><strong>{product.name}</strong><b>{ghanaCedis(productPricing(product).price)}</b></span></button><button type="button" className="saved-remove" onClick={()=>toggleWishlist(id)} aria-label={`Remove ${product.name} from saved items`}><X size={15}/></button></div>;})}</div>}
                {wishlist.length > 0 && <div className="saved-panel-footer"><button type="button" onClick={() => {setSavedOpen(false);pinnedDropdownsRef.current.delete("wishlistMenu");document.getElementById("products")?.scrollIntoView({behavior:"smooth",block:"start"});}}>{t("continueShopping")} <ArrowRight size={14}/></button></div>}
                {wishlist.length === 0 ? <div className="saved-empty"><Heart size={28}/><strong>{t("noSaved")}</strong><p>{t("tapHeart")}</p><button type="button" onClick={() => {closeDropdownByUser("wishlistMenu", setSavedOpen);document.getElementById("products")?.scrollIntoView({behavior:"smooth",block:"start"});}}>{t("exploreProducts")}</button></div> : <div className="saved-items-list">{wishlist.map(id => {const product=catalogue.find(item=>item.id===id); if(!product)return null; return <div className="saved-product" key={id}><button type="button" className="saved-product-main" onClick={()=>{setSelectedProduct(product);setActivePhoto(0);setSelectedSize("");setSelectedColor("");closeDropdownByUser("wishlistMenu", setSavedOpen);}}><MarketplaceImage src={product.image} alt={product.name}/><span><strong>{product.name}</strong><b>{ghanaCedis(productPricing(product).price)}</b></span></button><button type="button" className="saved-remove" onClick={()=>toggleWishlist(id)} aria-label={`Remove ${product.name} from saved items`}><X size={15}/></button></div>;})}</div>}
                {wishlist.length > 0 && <div className="saved-panel-footer"><button type="button" onClick={() => {closeDropdownByUser("wishlistMenu", setSavedOpen);document.getElementById("products")?.scrollIntoView({behavior:"smooth",block:"start"});}}>{t("continueShopping")} <ArrowRight size={14}/></button></div>}
              </div>}
            </div>
            <div className="account-switcher-wrap">
              <button type="button" className={`header-action account-header-action account-avatar-only ${isAuthenticated ? "account-avatar-authenticated" : "account-avatar-signed-out"}`} aria-label={accountAuthLoading ? "Checking account" : "Open account menu"} title={isAuthenticated ? fullName || "Account" : "Sign in or create an account"} aria-expanded={accountSwitcherOpen} onClick={() => { if (!isAuthenticated) { window.location.assign("/account?returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile"); return; } toggleDropdownByUser("accountMenu", accountSwitcherOpen, setAccountSwitcherOpen); setNotificationsOpen(false); }}>
                {isAuthenticated && profilePhotoUrl ? <Image className="header-profile-photo" src={profilePhotoUrl} alt="" width={40} height={40} unoptimized /> : <span className="account-avatar-fallback"><UserRound size={22} strokeWidth={2} /></span>}
                <span className="account-dropdown-indicator" aria-hidden="true"><ChevronDown size={13} strokeWidth={2.5} /></span><span className="account-profile-label">{isAuthenticated ? `Hi, ${(fullName || "").trim().split(/\s+/)[0] || "there"}` : "Sign In"}</span>
              </button>
              {accountSwitcherOpen && <div className="account-switcher-menu account-menu-expanded" role="menu" aria-label="Account menu">
                {!isAuthenticated && <>
                  <div className="account-switcher-current"><span className="account-avatar-fallback account-avatar-menu"><UserRound size={22} /></span><span><strong>{t("welcome")}</strong><small>{t("signInToAccess")}</small></span></div>
                  <div className="account-switcher-divider" />
                  <Link href="/account" role="menuitem" onClick={() => { setAccountSwitcherOpen(false); pinnedDropdownsRef.current.delete("accountMenu"); }}><LogIn size={17}/><span className="account-switcher-option-copy"><strong>Sign in</strong><small>Access your account and orders</small></span></Link>
                  <Link href="/signup" role="menuitem" onClick={() => { setAccountSwitcherOpen(false); pinnedDropdownsRef.current.delete("accountMenu"); }}><UserRound size={17}/><span className="account-switcher-option-copy"><strong>{t("createAccount")}</strong><small>{t("joinMarketplace")}</small></span></Link>
                </>}
                {isAuthenticated && <>
                <div className="account-switcher-current">{profilePhotoUrl ? <Image src={profilePhotoUrl} alt="" width={40} height={40} unoptimized /> : <span className="account-avatar-fallback account-avatar-menu"><UserRound size={22} /></span>}<span><strong>{fullName || "Your account"}</strong><small>Kejetia Online Mall</small></span></div>
                <div className="account-switcher-section-label">{t("switchAccount")}</div>
                <Link href="/" role="menuitem" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}><ShoppingBag size={17}/><span className="account-switcher-option-copy"><strong>{t("buyerAccount")}</strong><small>{t("manageOrders")}</small></span></Link>
                {(accountRole === "seller" || Boolean(sellerStatus)) && <Link href="/seller" role="menuitem" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}><Store size={17}/><span className="account-switcher-option-copy"><strong>{t("vendorAccount")}</strong><small>{sellerStatus === "approved" ? t("openWorkspace") : sellerStatus ? `${t("vendorStatus")}: ${sellerStatus}` : t("openWorkspace")}</small></span></Link>}
                <Link href={hasCompanyAccount ? "/advertise" : "/advertiser/signup"} role="menuitem" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}><Building2 size={17}/><span className="account-switcher-option-copy"><strong>{t("businessAccount")}</strong><small>{hasCompanyAccount ? t("openBusinessWorkspace") : t("createBusiness")}</small></span></Link>
                <div className="account-switcher-divider" />
                <Link href="/settings" role="menuitem" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}><Settings size={17}/> {t("settingsPrivacy")}</Link>
                <Link href="/help" role="menuitem" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}><CircleHelp size={17}/> {t("helpSupport")}</Link>
                <Link href="/help" role="menuitem" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}><Flag size={17}/> {t("reportProblem")}</Link>
                <Link href="/settings/display-accessibility" role="menuitem" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}><Accessibility size={17}/> {t("accessibility")}</Link>
                <button type="button" role="menuitem" onClick={async () => { try { await fetch("/api/auth/signout", { method: "POST" }); } finally { window.location.assign("/account"); } }}><LogOut size={17}/> {t("logOut")}</button>
                <div className="account-switcher-divider" />
                <nav className="account-menu-footer-links" aria-label="Legal and information links">
                  <Link href="/privacy" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}>{t("privacy")}</Link>
                  <Link href="/terms" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}>{t("terms")}</Link>
                  <Link href="/advertiser/signup" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}>{t("advertising")}</Link>
                  <Link href="/advertiser-legal" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}>{t("adChoices")}</Link>
                  <Link href="/cookies" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}>{t("cookies")}</Link>
                  <Link href="/help" onClick={() => closeDropdownByUser("accountMenu", setAccountSwitcherOpen)}>{t("more")}</Link>
                </nav>
                </>}
              </div>}
            </div>
            <div className="header-support-menu-wrap" style={{ position: "relative", flex: "0 0 auto" }} onMouseEnter={() => setSupportMenuOpen(true)}>
            <button type="button" className="header-action header-support-action" aria-label="Open support menu" title="Support and help centre" aria-haspopup="menu" aria-expanded={supportMenuOpen} onClick={() => {
              toggleDropdownByUser("supportMenu", supportMenuOpen, setSupportMenuOpen);
              setNotificationsOpen(false);
              setSavedOpen(false);
              pinnedDropdownsRef.current.delete("wishlistMenu");
              setAccountSwitcherOpen(false);
              pinnedDropdownsRef.current.delete("accountMenu");
              setHeaderFiltersOpen(false);
              pinnedDropdownsRef.current.delete("filters");
              setLanguageMenuOpen(false);
              pinnedDropdownsRef.current.delete("languageMenu");
              setMegaMenuOpen(false);
              pinnedDropdownsRef.current.delete("megaCategories");
              setSavedOpen(false); pinnedDropdownsRef.current.delete("wishlistMenu");
              setAccountSwitcherOpen(false); pinnedDropdownsRef.current.delete("accountMenu");
              setHeaderFiltersOpen(false); pinnedDropdownsRef.current.delete("filters");
              setLanguageMenuOpen(false); pinnedDropdownsRef.current.delete("languageMenu");
              setMegaMenuOpen(false); pinnedDropdownsRef.current.delete("megaCategories");
            }}>
              <Headphones size={18} strokeWidth={2} aria-hidden="true" />
              <span>Support</span>
            </button>
            {supportMenuOpen && <div role="menu" aria-label="Kejetia customer support" className="kejetia-support-dropdown" style={{ position: "absolute", zIndex: 1200, top: "calc(100% + 8px)", right: 0, width: "min(292px, calc(100vw - 24px))", padding: "0 6px 6px", border: "1px solid #e5e7eb", borderRadius: "7px", background: "#fff", color: "#252525", boxShadow: "0 10px 28px rgba(0,0,0,.16)", overflow: "hidden" }}>
              <div style={{ margin: "0 -6px 5px", padding: "8px 11px", background: "#f97316", color: "#fff", fontSize: "12px", fontWeight: 500, lineHeight: 1.3 }}>Customer support</div>
              {[
                { label: "Support centre", detail: "Account and shopping help", href: "/help", icon: <Headphones size={16} /> },
                { label: "Message support", detail: "Message our support team", href: "/messages", icon: <MessageCircle size={16} /> },
                { label: "Kejetia AI Chat Bot", detail: "Ask questions and get guided help", href: "/support/ai", icon: <MessageCircle size={16} /> },
                { label: "Chat on WhatsApp", detail: "Get help through WhatsApp", href: "https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support", external: true, icon: <MessageCircle size={16} /> },
                { label: "Email support", detail: "Email our customer care team", href: "mailto:support@kejetiaonlinemall.com", external: true, icon: <Headphones size={16} /> },
                { label: "Kejetia AI Chat Bot", detail: "Ask Kejetia AI for help", href: "/support/ai", icon: <Sparkles size={16} /> },
                { label: "Safety centre", detail: "Shop safely and avoid scams", href: "/legal/support-policy", icon: <ShieldCheck size={16} /> },
                { label: "Purchase guidance", detail: "Purchases, returns and disputes", href: "/legal/support-policy", icon: <PackageCheck size={16} /> },
                { label: "Privacy policy", detail: "How we handle your information", href: "/privacy", icon: <ShieldCheck size={16} /> },
                { label: "Terms of use", detail: "Kejetia marketplace terms", href: "/terms", icon: <CircleHelp size={16} /> }
              ].map((item) => {
                const style = { display: "flex", alignItems: "center", gap: "9px", width: "100%", minHeight: "38px", padding: "6px 8px", borderRadius: "5px", color: "#30343a", textDecoration: "none" as const, fontWeight: 400 };
                const copy = <span style={{ display: "flex", flexDirection: "column", gap: "2px", textAlign: "left", minWidth: 0 }}><span style={{ fontSize: "12px", fontWeight: 400, lineHeight: 1.25 }}>{item.label}</span><small style={{ fontSize: "10px", fontWeight: 400, lineHeight: 1.25, color: "#737b85" }}>{item.detail}</small></span>;
                if ("external" in item && item.external) return <a key={item.label} role="menuitem" href={item.href} target={item.href.startsWith("https://") ? "_blank" : undefined} rel={item.href.startsWith("https://") ? "noreferrer" : undefined} style={style} onClick={() => { setSupportMenuOpen(false); pinnedDropdownsRef.current.delete("supportMenu"); }}><span style={{ display: "inline-flex", color: "#59616b", flex: "0 0 auto" }}>{item.icon}</span>{copy}</a>;
                return <Link key={item.label} role="menuitem" href={item.href} style={style} onClick={() => { setSupportMenuOpen(false); pinnedDropdownsRef.current.delete("supportMenu"); }}><span style={{ display: "inline-flex", color: "#59616b", flex: "0 0 auto" }}>{item.icon}</span>{copy}</Link>;
                if ("external" in item && item.external) return <a key={item.label} role="menuitem" href={item.href} target={item.href.startsWith("https://") ? "_blank" : undefined} rel={item.href.startsWith("https://") ? "noreferrer" : undefined} style={style} onClick={() => closeDropdownByUser("supportMenu", setSupportMenuOpen)}><span style={{ display: "inline-flex", color: "#59616b", flex: "0 0 auto" }}>{item.icon}</span>{copy}</a>;
                return <Link key={item.label} role="menuitem" href={item.href} style={style} onClick={() => closeDropdownByUser("supportMenu", setSupportMenuOpen)}><span style={{ display: "inline-flex", color: "#59616b", flex: "0 0 auto" }}>{item.icon}</span>{copy}</Link>;
              })}
            </div>}
          </div>
          </div>
        </div>
        <nav className="storefront-primary-nav" aria-label={t("mainNavigation")}>
            <div className="storefront-nav-inner">
              <div className="all-categories-wrap" ref={categoryMenuRef} onKeyDown={(event) => {
                if (!categoryMenuOpen) return;
                const items = Array.from(categoryMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
                if (event.key === "Escape") {
                  event.preventDefault();
                  setCategoryMenuOpen(false);
                  pinnedDropdownsRef.current.delete("categories");
                  setCategoryMenuOpen(false); pinnedDropdownsRef.current.delete("categories");
                  categoryMenuRef.current?.querySelector<HTMLButtonElement>(".all-categories-trigger")?.focus();
                  return;
                }
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  if (!items.length) return;
                  const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
                  const nextIndex = event.key === "ArrowDown"
                    ? (currentIndex + 1) % items.length
                    : (currentIndex <= 0 ? items.length - 1 : currentIndex - 1);
                  items[nextIndex]?.focus();
                } else if (event.key === "Home" || event.key === "End") {
                  event.preventDefault();
                  (event.key === "Home" ? items[0] : items[items.length - 1])?.focus();
                }
              }}>
                <button type="button" className="all-categories-trigger" aria-expanded={categoryMenuOpen} aria-controls="all-categories-menu" onClick={() => toggleDropdownByUser("categories", categoryMenuOpen, setCategoryMenuOpen)} onKeyDown={(event) => {
                  if (event.key === "ArrowDown" && !categoryMenuOpen) {
                    event.preventDefault();
                    pinnedDropdownsRef.current.add("categories");
                    setCategoryMenuOpen(true);
                    window.requestAnimationFrame(() => categoryMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus());
                  } else if (event.key === "Escape" && categoryMenuOpen) {
                    event.preventDefault();
                    setCategoryMenuOpen(false);
                    pinnedDropdownsRef.current.delete("categories");
                    setCategoryMenuOpen(false); pinnedDropdownsRef.current.delete("categories");
                  }
                }}>
                  <Menu size={19} strokeWidth={2.4} aria-hidden="true" />
                  <span>{t("allCategories")}</span>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
                {categoryMenuOpen && <div className="all-categories-menu" id="all-categories-menu" role="menu" aria-label="Shop all categories">
                  <button type="button" role="menuitem" onClick={() => { setActiveCategory("All"); refreshCatalogueWithFilters({}, search, "All", activeBusinessType); setCategoryMenuOpen(false); pinnedDropdownsRef.current.delete("categories"); document.getElementById("products")?.scrollIntoView({ behavior: "smooth" }); }}>{t("allProducts")} <ArrowRight size={14}/></button>
                  {categories.map(category => <button type="button" role="menuitem" key={category.name} onClick={() => { setActiveCategory(category.name); refreshCatalogueWithFilters({}, search, category.name, activeBusinessType); setCategoryMenuOpen(false); pinnedDropdownsRef.current.delete("categories"); document.getElementById("products")?.scrollIntoView({ behavior: "smooth" }); }}>{categoryName(category.name)} <ArrowRight size={14}/></button>)}
                </div>}
              </div>
              <Link className="storefront-nav-link is-current" href="/" aria-current="page">{t("home")}</Link>
              <a className="storefront-nav-link" href="#deals">Deals</a>
              <a className="storefront-nav-link" href="#products">Brand Stores</a>
              <Link className="storefront-nav-link" href="/advertise">Promotions</Link>
              <a className="storefront-nav-link" href="#products">New Arrivals</a>
              <a className="storefront-nav-link" href="#products">Best Sellers</a>
              <Link className="storefront-nav-link" href="/seller/onboarding">Sell on Kejetia</Link>
              <span className="storefront-nav-spacer" />

            </div>
          </nav>


      <section className="trust-strip kejetia-benefits-strip" aria-label="Why choose Kejetia Online Mall" style={{ display: "block", position: "relative", visibility: "visible", opacity: 1, height: 28, minHeight: 28, maxHeight: 28, margin: 0, padding: 0, backgroundColor: "#e5e7eb", backgroundImage: "none" }}>
        <div className="container trust-inner">
          <div className="kejetia-category-mega-wrap">
            <button
              type="button"
              className="kejetia-category-mega-trigger"
              aria-expanded={megaMenuOpen}
              aria-controls="kejetia-category-mega-menu"
              onClick={() => {
                // Hover may already have opened the panel without pinning it.
                // The first click should pin the open panel, not immediately close it.
                const shouldClose = megaMenuOpen && pinnedDropdownsRef.current.has("megaCategories");
                const nextOpen = !shouldClose;

                if (nextOpen) {
                  setMegaMenuActiveCategory("Featured");
                  pinnedDropdownsRef.current.add("megaCategories");
                } else {
                  pinnedDropdownsRef.current.delete("megaCategories");
                }

                setMegaMenuOpen(nextOpen);

                setHeaderFiltersOpen(false);
                pinnedDropdownsRef.current.delete("filters");
                setLanguageMenuOpen(false);
                pinnedDropdownsRef.current.delete("languageMenu");
                setCategoryMenuOpen(false);
                pinnedDropdownsRef.current.delete("categories");
                closeDropdownByUser("filters", setHeaderFiltersOpen);
                closeDropdownByUser("languageMenu", setLanguageMenuOpen);
                closeDropdownByUser("categories", setCategoryMenuOpen);
              }}
            >
              <LayoutGrid size={17} strokeWidth={1.9} aria-hidden="true" />
              <span>Categories</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            {megaMenuOpen && <>
              <button
                type="button"
                className="kejetia-category-backdrop"
                aria-label="Close category menu"
                tabIndex={-1}
                onClick={() => closeDropdownByUser("megaCategories", setMegaMenuOpen)}
              />
              <section className="kejetia-category-mega-menu" id="kejetia-category-mega-menu" role="dialog" aria-modal="true" aria-labelledby="kejetia-category-mega-title">
                <aside className="kejetia-category-sidebar">
                  <div className="kejetia-category-sidebar-heading">
                    <div>
                      <small>EXPLORE KEJETIA</small>
                      <strong id="kejetia-category-mega-title">Shop by category</strong>
                    </div>
                    <button type="button" className="kejetia-category-close" aria-label="Close categories" onClick={() => closeDropdownByUser("megaCategories", setMegaMenuOpen)}><X size={16} /></button>
                  </div>
                  <button
                    type="button"
                    className={megaMenuActiveCategory === "Featured" ? "kejetia-category-option is-active" : "kejetia-category-option"}
                    aria-pressed={megaMenuActiveCategory === "Featured"}
                    onMouseEnter={() => setMegaMenuActiveCategory("Featured")}
                    onFocus={() => setMegaMenuActiveCategory("Featured")}
                    onClick={() => setMegaMenuActiveCategory("Featured")}
                  >
                    <span className="kejetia-category-option-label"><Sparkles size={16} aria-hidden="true" /> Featured</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                  {categories.map((category) => {
                    const CategoryIcon = iconMap[category.icon] || ShoppingBag;
                    const isActive = megaMenuActiveCategory === category.name;
                    return <button
                      key={category.name}
                      type="button"
                      className={isActive ? "kejetia-category-option is-active" : "kejetia-category-option"}
                      aria-pressed={isActive}
                      onMouseEnter={() => setMegaMenuActiveCategory(category.name)}
                      onFocus={() => setMegaMenuActiveCategory(category.name)}
                      onClick={() => setMegaMenuActiveCategory(category.name)}
                    >
                      <span className="kejetia-category-option-label"><CategoryIcon size={16} aria-hidden="true" /> {categoryName(category.name)}</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>;
                  })}
                </aside>
                <div className="kejetia-category-mega-content">
                  <div className="kejetia-category-mega-heading">
                    <div>
                      <small>DISCOVER SOMETHING NEW</small>
                      <h2>{megaMenuActiveCategory === "Featured" ? "Popular categories and finds" : categoryName(megaMenuActiveCategory)}</h2>
                      <p>Explore popular picks from sellers across Ghana.</p>
                    </div>
                    <button type="button" className="kejetia-category-view-all" onClick={() => applyMegaMenuSelection("", megaMenuActiveCategory === "Featured" ? "All" : megaMenuActiveCategory)}>
                      View all <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="kejetia-category-tile-grid">
                    {megaMenuTiles.map((tile, index) => <button
                      key={tile.label}
                      type="button"
                      className="kejetia-category-tile"
                      onClick={() => applyMegaMenuSelection(tile.label, megaMenuActiveCategory === "Featured" ? "All" : megaMenuActiveCategory)}
                    >
                      <span className="kejetia-category-tile-image">
                        <MarketplaceImage src={tile.image} alt="" width={96} height={96} sizes="96px" loading={index > 4 ? "lazy" : "eager"} />
                      </span>
                      <span className="kejetia-category-tile-label">{tile.label}</span>
                    </button>)}
                  </div>
                </div>
              </section>
            </>}
          </div>
          <div className="kejetia-benefits-heading">
            <small>WHY KEJETIA</small>
            <strong>Why choose Kejetia Online Mall?</strong>
          </div>
          <div className="kejetia-benefit-item"><Store size={21} strokeWidth={1.9} aria-hidden="true" /><span><b>Discover Ghanaian businesses</b><small>Brands and sellers in one place</small></span></div>
          <div className="kejetia-benefit-item"><MessageCircle size={21} strokeWidth={1.9} aria-hidden="true" /><span><b>Contact sellers directly</b><small>Ask questions and arrange your purchase</small></span></div>
        </div>
      </section>
      </header>

      <section className="fresh-home-hero" aria-label="Featured shopping collections">
        <div className="fresh-home-pair">
          {([0, 1] as const).map((offset) => {
            const slideIndex = (homeHeroIndex + offset) % HOME_HERO_SLIDES.length;
            const slide = HOME_HERO_SLIDES[slideIndex];
            return <Link className={`fresh-home-card fresh-home-card--${slide.theme}`} href={slide.href} key={slideIndex} onClick={(event) => { if (slide.href !== "#products") return; event.preventDefault(); setSearchResultsVisible(true); window.requestAnimationFrame(() => window.requestAnimationFrame(() => document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }))); }}>
              {/* The hero uses source-CDN srcSet candidates to avoid shipping a 1200px image to every mobile viewport. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="fresh-home-card-image"
                src={slide.image}
                srcSet={getResponsiveHeroImageSrcSet(slide.image)}
                sizes="50vw"
                alt=""
                loading={slideIndex < 2 ? "eager" : "lazy"}
                fetchPriority={slideIndex < 2 ? "high" : "auto"}
              />
              <span className="fresh-home-card-shade" aria-hidden="true" />
              <span className="fresh-home-card-copy">
                <small>{slide.eyebrow}</small>
                <strong>{slide.title}</strong>
                <span>{slide.copy}</span>
                <b>{slide.cta} <ArrowRight size={18} aria-hidden="true" /></b>
              </span>
            </Link>;
          })}
        </div>
        <div className="fresh-home-pagination" role="group" aria-label="Choose featured collection">
          {HOME_HERO_SLIDES.map((slide, index) => <button key={slide.title} type="button" className={index === homeHeroIndex ? "is-active" : ""} aria-label={`Start featured collection rotation at item ${index + 1}`} aria-pressed={index === homeHeroIndex} onClick={() => setHomeHeroIndex(index)} />)}
        </div>
      </section>

      <h1 className="homepage-seo-heading">Shop Products from Ghanaian Vendors on Kejetia Online Mall</h1>

      {(() => {
        const topStripAds = activeAdCampaigns.filter(c => c.placement === "top_strip" && (c.creativeText || /\.gif(?:[?#]|$)/i.test(c.creativeUrl)));
        const spotlightAds = activeAdCampaigns.filter(c => c.placement === "homepage_spotlight" && c.creativeUrl);
        const premiumAds = activeAdCampaigns.filter(c => ["festival_takeover", "brand_store"].includes(c.placement) && c.creativeUrl);
        const safeDestination = (url: string) => { try { const parsed = new URL(url); return ["https:", "http:"].includes(parsed.protocol) ? parsed.toString() : "/advertise"; } catch { return "/advertise"; } };
        const destination = (c: typeof activeAdCampaigns[number]) => safeDestination(c.destinationUrl);
        const promoSlotCount = HOMEPAGE_PROMOTION_SLOT_COUNT;
        const spotlight = spotlightAds[activeAdIndex % promoSlotCount] ?? null;
        const premiumPageCount = Math.max(1, Math.ceil(premiumAds.length / premiumCardsPerPage));
        const safePremiumPageIndex = ((premiumPageIndex % premiumPageCount) + premiumPageCount) % premiumPageCount;
        return <section className="homepage-campaign-layout" aria-label="Sponsored campaigns">

          <section className="campaign-premium-deals" aria-label={t("premiumDeals")}>
            <span className="visually-hidden" aria-live="polite" aria-atomic="true">{`Premium deals page ${safePremiumPageIndex + 1} of ${premiumPageCount}`}</span>
            <div className="campaign-section-heading campaign-premium-heading"><div className="campaign-premium-title-group"><h2><Crown size={22} fill="currentColor" strokeWidth={2.4}/> {t("premiumDeals")} <span>{t("sponsored")}</span></h2><p className="campaign-premium-subtitle">{t("premiumSubtitle")}</p></div><Link className="campaign-advertise-brand-cta" href="/advertise"><Megaphone size={19} strokeWidth={2.1}/> {t("advertiseBrand")} <ArrowRight size={18} strokeWidth={2.4}/></Link></div>
            <div className="campaign-premium-grid campaign-premium-reference-grid" aria-label="Premium brand promotion slots">
              {Array.from({ length: premiumAds.length > 0 ? Math.min(premiumCardsPerPage, premiumAds.length) : premiumCardsPerPage }, (_, slot) => slot).map(slot => {
                const slotIndex = safePremiumPageIndex * premiumCardsPerPage + slot;
                const ad = premiumAds.length > 0
                  ? premiumAds[slotIndex % premiumAds.length] ?? null
                  : null;
                if (ad) return <AdvertisingTrackedLink href={destination(ad)} campaignId={ad.id} className="campaign-premium-tile" key={ad.id}>
                  <Image src={ad.creativeUrl} alt={ad.name} fill sizes="(max-width: 760px) 100vw, 50vw" priority={slot === 0} fetchPriority={slot === 0 ? "high" : "auto"} unoptimized />
                  <span className="campaign-image-shade" />
                  <span className="campaign-premium-copy"><small><Crown size={13} fill="currentColor" /> {t("premiumBrandDeal")}</small><strong>{ad.name}</strong>{ad.creativeText ? <span>{ad.creativeText}</span> : null}<span className="campaign-premium-discover">{t("discoverMore")} <ArrowRight size={14} /></span></span>
                  <span className="campaign-ad-tag">Ad</span>
                </AdvertisingTrackedLink>;
                const womanSlide = slotIndex % 2 === 0;
                return <Link href="#products" className={`campaign-premium-tile campaign-premium-slot campaign-premium-akwaaba ${womanSlide ? "campaign-premium-akwaaba-welcome" : "campaign-premium-akwaaba-deals"}`} key={`premium-slot-${slotIndex}`} aria-label={`Replaceable premium promotion slot ${slotIndex + 1}`}>
                  <Image src={womanSlide ? "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&h=675&q=80" : "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1200&h=675&q=80"} alt="" fill sizes="(max-width: 760px) 100vw, 50vw" priority={slot === 0} fetchPriority={slot === 0 ? "high" : "auto"} unoptimized />
                  <span className="campaign-image-shade" />
                  <span className="campaign-premium-copy"><small><Sparkles size={13} /> AKWAABA · {t("premiumPromotion")}</small><strong>{womanSlide ? t("shopSmartSaveMore") : t("welcomeDeals")}</strong><span>{womanSlide ? t("favouriteMarketplace") : t("greatProductsSpecialPrices")}</span><span className="campaign-premium-discover">{t("shopNow")} <ArrowRight size={14} /></span></span>
                  <span className="campaign-ad-tag">Akwaaba</span>
                </Link>;
              })}
            </div>
          </section>
          <section id="deals" className="campaign-deal-tiles container" aria-label="Shop promotions">
            <button type="button" className="campaign-deal-tile campaign-deal-flash" onClick={() => { setSpotlightCollection("flash-sale"); document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><span className="campaign-deal-icon">ϟ</span><strong>Flash Sale</strong><small>Limited-time offers</small><span className="campaign-deal-cta">{t("shopNow")} <ArrowRight size={14}/></span></button>
            <button type="button" className="campaign-deal-tile campaign-deal-black-friday" disabled={activeFeaturedSeasonalKey !== "black-friday"} aria-disabled={activeFeaturedSeasonalKey !== "black-friday"} onClick={() => { if (activeFeaturedSeasonalKey !== "black-friday") return; setSpotlightCollection("black-friday"); document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><span className="campaign-deal-icon">%</span><strong>Black Friday</strong><small>Biggest deals</small><span className="campaign-deal-cta">{t("shopNow")} <ArrowRight size={14}/></span></button>
            <button type="button" className="campaign-deal-tile campaign-deal-christmas" disabled={activeFeaturedSeasonalKey !== "christmas"} aria-disabled={activeFeaturedSeasonalKey !== "christmas"} onClick={() => { if (activeFeaturedSeasonalKey !== "christmas") return; setSpotlightCollection("christmas"); document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><span className="campaign-deal-icon">✧</span><strong>Christmas Deals</strong><small>Seasonal favourites</small><span className="campaign-deal-cta">{t("shopNow")} <ArrowRight size={14}/></span></button>
            <button type="button" className="campaign-deal-tile campaign-deal-top" onClick={() => { setSpotlightCollection("best-deals"); document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><span className="campaign-deal-icon">◆</span><strong>Top Deals</strong><small>Great prices</small><span className="campaign-deal-cta">{t("shopNow")} <ArrowRight size={14}/></span></button>
            <button type="button" className="campaign-deal-tile campaign-deal-best" onClick={() => { setSpotlightCollection("top-rated"); document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><span className="campaign-deal-icon">★</span><strong>Best Sellers</strong><small>Popular picks</small><span className="campaign-deal-cta">{t("shopNow")} <ArrowRight size={14}/></span></button>
            <a href="#featured-stores" className="campaign-deal-tile campaign-deal-verified"><span className="campaign-deal-icon">✓</span><strong>Verified Stores</strong><small>Shop with confidence</small><span className="campaign-deal-cta">View stores <ArrowRight size={14}/></span></a>
          </section>
          {topStripAds.length > 0 && <div className="campaign-announcement-strip" aria-label="Sponsored announcement"><span className="campaign-announcement-tag">AD</span><div className="campaign-announcement-track">{topStripAds.map((c,i)=><Link key={c.id} href={destination(c)}>{c.creativeText}{/\.gif(?:[?#]|$)/i.test(c.creativeUrl) && <Image src={c.creativeUrl} alt="" width={96} height={26} unoptimized style={{ width: 96, height: 26, objectFit: "contain", verticalAlign: "middle" }}/>}{i<topStripAds.length-1?<span aria-hidden="true">　•　</span>:null}</Link>)}</div><span className="campaign-announcement-label">Sponsored</span></div>}
          <section className={spotlight ? "campaign-savings-banner campaign-spotlight-carousel" : "campaign-savings-banner"} aria-label={spotlight ? "Homepage spotlight promotion carousel" : "Promote your products"}>
            {spotlight ? <>
              <AdvertisingTrackedLink href={destination(spotlight)} campaignId={spotlight.id} className="campaign-spotlight-slide" key={spotlight.id}>
                <Image src={spotlight.creativeUrl} alt={spotlight.name} fill sizes="(max-width: 760px) 100vw, 1200px" unoptimized/>
                <span className="campaign-spotlight-shade"/>
                <span className="campaign-savings-copy"><small>SPONSORED SPOTLIGHT</small><strong>{spotlight.name}</strong><span>{spotlight.creativeText || "Discover this approved promotion on Kejetia Market."}</span></span>
                <span className="campaign-savings-cta">Discover promotion <ArrowRight size={17}/></span>
              </AdvertisingTrackedLink>
              {<div className="campaign-spotlight-controls"><span>Spotlight {activeAdIndex % promoSlotCount + 1} of {promoSlotCount}</span><div className="campaign-carousel-controls"><button type="button" aria-label="Previous spotlight promotion" onClick={() => setActiveAdIndex(index => (index - 1 + promoSlotCount) % promoSlotCount)}>‹</button><button type="button" aria-label="Next spotlight promotion" onClick={() => setActiveAdIndex(index => (index + 1) % promoSlotCount)}>›</button></div></div>}
            </> : <>
              <div className="campaign-savings-copy">
                <small className="campaign-paid-label">SPONSORED CAMPAIGN · PAID PLACEMENT</small>
                <strong>{t("savingsTitle")}</strong>
                <span>{t("savingsSubtitle")}</span>
              </div>
              <Link href="#products" className="campaign-savings-cta">{t("shopDeals")} <ArrowRight size={17}/></Link>
              <div className="campaign-savings-decor campaign-savings-placeholder" aria-hidden="true" />
            </>}
          </section>

          <section id="categories" className="storefront-reference-categories container" aria-labelledby="storefront-reference-categories-title">
            <div className="storefront-reference-section-head">
              <h2 id="storefront-reference-categories-title">Shop by Category</h2>
              <button type="button" onClick={() => { setCategoryMenuOpen(true); document.querySelector(".all-categories-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>View all categories <ArrowUpRight size={17} aria-hidden="true" /></button>
            </div>
            <div className="storefront-reference-category-grid">
              {categories.slice(0, 7).map((category) => {
                const CategoryIcon = iconMap[category.icon] || ShoppingBag;
                return <button type="button" className="storefront-reference-category-tile" key={category.name} onClick={() => {
                  setActiveCategory(category.name);
                  refreshCatalogueWithFilters({}, search, category.name, activeBusinessType);
                  document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}>
                  <span className="storefront-reference-category-icon"><CategoryIcon size={27} strokeWidth={1.8} aria-hidden="true" /></span>
                  <strong>{categoryName(category.name)}</strong>
                </button>;
              })}
              <button type="button" className="storefront-reference-category-tile storefront-reference-category-more" onClick={() => {
                setCategoryMenuOpen(true);
                document.querySelector(".all-categories-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}>
                <span className="storefront-reference-category-icon"><LayoutGrid size={27} strokeWidth={1.8} aria-hidden="true" /></span>
                <strong>More categories</strong>
              </button>
            </div>
          </section>

        </section>;
      })()}

      {assistantOpen && <section id="kejetia-ai-assistant" className="shopping-assistant container" role="region" aria-label={language === "fr" ? "Assistant d'achat IA" : language === "tw" ? "Kejetia AI boafoɔ" : "Kejetia AI shopping assistant"}>
        <div className="shopping-assistant-heading">
          <div className="shopping-assistant-brand"><span className="shopping-assistant-icon"><Sparkles size={18}/></span><div><strong>Kejetia AI Assistant</strong><small>{language === "tw" ? "Nsɛm ho mmoa ne nneɛma a wopɛ hwehwɛ" : language === "fr" ? "Aide à la recherche et aux achats" : "Shopping help, product discovery and answers"}</small></div></div>
          <button type="button" className="shopping-assistant-close" aria-label="Close AI assistant" onClick={() => setAssistantOpen(false)}><X size={18}/></button>
        </div>
        <form className="shopping-assistant-form" onSubmit={(event) => { event.preventDefault(); void askAssistant(assistantQuestion); }}>
          <input value={assistantQuestion} onChange={(event) => setAssistantQuestion(event.target.value)} maxLength={600} placeholder={language === "tw" ? "Bisa wo nsɛmmisa wɔ Twi mu…" : language === "fr" ? "Posez votre question en français…" : "Ask about products or how to shop…"} aria-label="Ask Kejetia AI a question" />
          <button type="submit" disabled={assistantBusy || assistantQuestion.trim().length < 2}><Send size={16}/><span>{language === "fr" ? "Envoyer" : language === "tw" ? "Bisa" : "Ask"}</span></button>
        </form>
        {assistantBusy && <div className="shopping-assistant-loading" role="status"><LoaderCircle size={18} className="search-spin"/><span>{language === "tw" ? "AI redi ho…" : language === "fr" ? "L’assistant prépare une réponse…" : "Kejetia AI is preparing a helpful answer…"}</span></div>}
        {assistantAnswer && !assistantBusy && <div className="shopping-assistant-response">
          <div className="shopping-assistant-response-copy"><MessageCircle size={17}/><p>{assistantAnswer}</p></div>
          <div className="shopping-assistant-actions">
            <button type="button" className="shopping-assistant-speak" disabled={voiceTranscribing || assistantBusy} onClick={() => void startOrStopVoiceSearch(true)}><Mic size={16}/><span>{voiceListening ? (language === "fr" ? "Touchez pour terminer l’écoute" : language === "tw" ? "Mia bio na wie" : "Tap to finish listening") : (language === "fr" ? "Parler à Kejetia AI" : language === "tw" ? "Ka kyerɛ Kejetia AI" : "Talk to Kejetia AI")}</span></button>
            <button type="button" className="shopping-assistant-speak" disabled={assistantSpeechBusy} onClick={() => void speakAssistantReply(assistantAnswer, assistantAnswerLanguage)}>{assistantSpeechBusy ? <LoaderCircle size={16} className="search-spin"/> : <Volume2 size={16}/>}<span>{assistantSpeechBusy ? (language === "fr" ? "Préparation audio…" : language === "tw" ? "Wɔreyɛ nne…" : "Preparing audio…") : (language === "fr" ? "Écouter la réponse" : language === "tw" ? "Tie mmuaeɛ no" : "Talk back / Listen")}</span></button>
            <label className="shopping-assistant-auto-speak"><input type="checkbox" checked={assistantAutoSpeak} onChange={(event) => setAssistantAutoSpeak(event.target.checked)} /><span>{language === "fr" ? "Lire les prochaines réponses automatiquement" : language === "tw" ? "Kenkan mmuaeɛ foforo no ma me" : "Speak new answers automatically"}</span></label>
          </div>
          {assistantAudioUrl && <audio ref={assistantAudioRef} className="shopping-assistant-audio" controls preload="none" src={assistantAudioUrl} aria-label="Spoken Kejetia AI response" />}
        </div>}
        <p className="shopping-assistant-disclaimer">{language === "fr" ? "Vérifiez les prix et les détails sur la fiche produit. L’IA peut se tromper." : language === "tw" ? "Hwɛ boɔ ne nneɛma ho nsɛm wɔ product page no so. AI betumi adi mfomso." : "Check prices and product details on the listing. AI responses can be imperfect."}</p>
      </section>}

      {(voiceListening || voiceTranscribing || visualSearchLoading) && <p className="search-status" role="status">{voiceListening ? (language === "tw" ? "Listening for Asante Twi…" : language === "fr" ? "Listening in French…" : "Listening in English…") : voiceTranscribing ? "Transcribing your voice search…" : "Finding visually similar products…"}</p>}


      <section id="products" className="section container product-section">
        <div className="section-head"><div><span className="section-kicker">{t("productEyebrow")}</span><h2>{language === "fr" ? "Produits à la une" : language === "tw" ? "Nneɛma a yɛapaw" : "Featured Products"}</h2><p>{language === "fr" ? "Sélectionnés pour vous" : language === "tw" ? "Wɔapaw ama wo" : "Handpicked for you"}</p>{activeCollectionStatus === "error" && <small className="catalogue-note" role="status">{spotlightCollection === "featured" ? "We couldn’t load products right now. Please try again shortly." : "This collection couldn’t be loaded. Please try again shortly."}</small>}</div><div className="product-controls"><span>{activeCollectionStatus === "loading" ? t("loadingProducts") : `${spotlightCollection === "featured" ? (visualMatches !== null ? filtered.length : catalogueTotal) : spotlightTotal} ${t("items")}`}</span></div></div>
        {seoProductLinks.length > 0 && <nav className="seo-listing-links" aria-label="Browse current product listings"><span>Browse current listings: </span>{seoProductLinks.map((item, index) => <span key={item.slug}>{index > 0 ? " · " : ""}<a href={`/product/${encodeURIComponent(item.slug)}`}>{item.name}</a></span>)}</nav>}
        <div className="spotlight-collection-tabs" role="tablist" aria-label="Featured product collections">
          {([
            ["featured", language === "tw" ? "Wɔapaw" : language === "fr" ? "À la une" : "Featured"],
            ["top-rated", language === "tw" ? "Nneɛma a wɔkamfo" : language === "fr" ? "Les mieux notés" : "Top Rated"],
            ["new-arrivals", language === "tw" ? "Nneɛma foforo" : language === "fr" ? "Nouveautés" : "New Arrivals"],
            ["best-deals", language === "tw" ? "Bo pa" : language === "fr" ? "Bonnes affaires" : "Best Deals"],
            ["popular-picks", language === "tw" ? "Nneɛma a wɔpɛ" : language === "fr" ? "Les plus populaires" : "Popular Picks"],
            ["black-friday", "Black Friday"],
            ["akwaaba", "Akwaaba Sales"],
            ["christmas", language === "fr" ? "Offres de Noël" : language === "tw" ? "Buronyɛ afɔre" : "Christmas Offers"],
            ["eid", "Happy Eid"],
            ["akwasidae", "Akwasidae"],
            ["lucky-day-sales", "Lucky Day Sales"],
            ["bronya-akyedee", "Bronya Akyedeɛ"],
            ["otekokooso", "Otekokooso"],
            ["opemsuo", "Opemsuo"],
            ["flash-sale", "Flash Sale"],
            ["limited-time", language === "fr" ? "Offre à durée limitée" : language === "tw" ? "Mfaso a bere sua" : "Limited-Time Offers"],
            ["percentage-off", language === "fr" ? "Réductions en pourcentage" : language === "tw" ? "Boɔ a wɔate" : "Percentage-Off Sales"]
          ] as const).filter(([key]) => !seasonalFeaturedKeys.has(key) || key === activeFeaturedSeasonalKey).map(([key,label]) => <button key={key} type="button" role="tab" aria-selected={spotlightCollection === key} className={spotlightCollection === key ? "spotlight-collection-tab is-active" : "spotlight-collection-tab"} onClick={() => setSpotlightCollection(key)}>{label}</button>)}
        </div>
        <div className="active-filters">{activeCategory !== "All" && <button onClick={() => { setActiveCategory("All"); refreshCatalogueWithFilters({}, search, "All", activeBusinessType); }}>{activeCategory} <X size={13} /></button>}{activeBusinessType && <button onClick={() => { setActiveBusinessType(""); refreshCatalogueWithFilters({}, search, activeCategory, ""); }}>{businessTypeLabels[activeBusinessType as SellerBusinessType] || activeBusinessType} <X size={13} /></button>}{activeBrand && <button onClick={() => { setActiveBrand(""); refreshCatalogueWithFilters({ brand: "" }); }}>Brand: {activeBrand} <X size={13} /></button>}{minPrice !== "" && <button onClick={() => { setMinPrice(""); refreshCatalogueWithFilters({ minPrice: "" }); }}>From GH₵{minPrice} <X size={13} /></button>}{maxPrice !== "" && <button onClick={() => { setMaxPrice(""); refreshCatalogueWithFilters({ maxPrice: "" }); }}>To GH₵{maxPrice} <X size={13} /></button>}{minRating !== "" && <button onClick={() => { setMinRating(""); refreshCatalogueWithFilters({ minRating: "" }); }}>{minRating}+ stars <X size={13} /></button>}{stockStatus && <button onClick={() => { setStockStatus(""); refreshCatalogueWithFilters({ stockStatus: "" }); }}>{stockStatus === "in-stock" ? "In stock" : "Sold out"} <X size={13} /></button>}{dealsOnly && <button onClick={() => { setDealsOnly(false); refreshCatalogueWithFilters({ dealsOnly: false }); }}>Discounted only <X size={13} /></button>}{search && <button onClick={() => { setSearch(""); refreshCatalogueWithFilters({}, "", activeCategory, activeBusinessType); }}>Search: {search} <X size={13} /></button>}</div>
        {displayedProducts.length ? <><div className="product-grid">
          {displayedProducts.map((product) => {
          const productRecord = product as typeof product & { images?: string[]; description?: string; sizes?: string[]; colors?: string[]; options?: Record<string,string[]>; stock?: number; sku?: string; brand?: string; warranty?: string; shippingInfo?: string; condition?: string };
          
          return <article key={product.id} className="product-card" data-product-id={product.id}>
            <div className={`product-image ${typeof productRecord.stock === "number" && productRecord.stock < 1 ? "product-image-sold-out" : ""}`}>
              <button type="button" className="product-image-open" onClick={() => { setSelectedProduct(productRecord); setActivePhoto(0); setSelectedSize(""); setSelectedColor(""); }} aria-label={`View ${product.name}`}>
                <MarketplaceImage src={product.image} alt={product.name} loading="lazy" />
              </button>
              {typeof productRecord.stock === "number" && productRecord.stock < 1 ? <span className="product-badge sold-out-badge">{t("soldOut")}</span> : <>{spotlightCollection === "featured" && product.featured === true && <span className="product-badge featured-product-badge">Featured</span>}{productPricing(product).hasDiscount && <span className="product-badge discount-percentage-badge">{productPricing(product).discountPercent}% OFF</span>}{activePromotionLabel(productRecord.promotion) && <span className="product-badge">{activePromotionLabel(productRecord.promotion)}</span>}{!productPricing(product).hasDiscount && !activePromotionLabel(productRecord.promotion) && product.badge && <span className="product-badge">{product.badge}</span>}</>}
              {typeof productRecord.stock === "number" && productRecord.stock < 1 && <span className="sold-out-overlay" aria-label="Sold out">{t("soldOut")}</span>}
              <button className={`heart-button ${wishlist.includes(product.id) ? "is-saved" : ""}`} aria-label={wishlist.includes(product.id) ? t("removeSaved") : t("saveProduct")} onClick={(event) => { event.stopPropagation(); toggleWishlist(product.id); }}><Heart size={18} fill={wishlist.includes(product.id) ? "currentColor" : "none"} /></button>
            </div>
            <div className="product-info">
              <span className="product-category">{product.category}</span>
              <button type="button" className="product-title-button" onClick={() => { setSelectedProduct(productRecord); setActivePhoto(0); setSelectedSize(""); setSelectedColor(""); }}>{product.name}</button>
              <div className="rating rating-unrated">{product.reviews > 0 && product.rating > 0 ? <><Star size={14} fill="currentColor" /> <b>{product.rating.toFixed(1)}</b> <span>({product.reviews})</span></> : <span>{t("newListing")}</span>}</div>
              <div className="product-price"><b>{ghanaCedis(productPricing(product).price)}</b>{productPricing(product).hasDiscount && <del>{ghanaCedis(productPricing(product).listPrice)}</del>}</div>
              <div className="product-seller-details">
                {product.storeName?.trim() ? <button type="button" className="seller-store-label seller-store-search" onClick={(event) => { event.stopPropagation(); const store = product.storeName?.trim(); if (store) { setSearch(store); refreshCatalogueWithFilters({}, store); document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }); } }} aria-label={`Find products from ${product.storeName}`}><Store size={13} /> Store: <strong>{product.storeName}</strong></button> : <span className="seller-store-label"><Store size={13} /> Store: <strong>Store details not provided</strong></span>}
                <span className="seller-name">Vendor: <strong>{product.seller || "Marketplace vendor"}</strong>{product.sellerBusinessVerified && <BadgeCheck size={13} aria-label={t("verifiedBusiness")} />}</span>
              </div>
              <p className="product-description-preview">{product.description?.trim() || "The vendor has not added a description yet. Contact the vendor to confirm product details and availability."}</p>
              <div className="product-card-actions" aria-label="Seller contact and listing actions">
                <button type="button" className="product-whatsapp-button" onClick={(event) => { event.stopPropagation(); void contactSellerOnWhatsApp(product); }}><MessageCircle size={13} /> WhatsApp</button>
                <button type="button" className="product-call-button" onClick={(event) => { event.stopPropagation(); void callSeller(product); }}><Phone size={13} /> Call</button>
                <button type="button" className="product-details-button" onClick={(event) => { event.stopPropagation(); window.location.assign("/messages?productId=" + encodeURIComponent(product.id)); }}><MessageCircle size={13} /> Message</button>
              </div>
            </div>
          </article>;
        })}
        </div>{activeCollectionHasMore && <div className="catalogue-pagination"><button type="button" className="button button-primary" onClick={() => void (spotlightCollection === "featured" ? loadMoreProducts() : loadMoreSpotlightProducts())} disabled={spotlightCollection === "featured" ? catalogueLoadingMore : spotlightLoadingMore} aria-busy={spotlightCollection === "featured" ? catalogueLoadingMore : spotlightLoadingMore}>{(spotlightCollection === "featured" ? catalogueLoadingMore : spotlightLoadingMore) ? <><LoaderCircle size={16} className="search-spin"/> Loading products…</> : "Load more products"}</button></div>}</> : <div className="empty-state">
          {activeCollectionStatus === "loading" ? <>
            <LoaderCircle size={30} className="search-spin" />
            <h3>{t("loadingProducts")}</h3>
            <p>{t("loadingProductsDescription")}</p>
          </> : activeCollectionStatus === "error" ? <>
            <CircleHelp size={30} />
            <h3>{t("catalogueUnavailable")}</h3>
            <p>{spotlightCollection === "featured" ? t("catalogueUnavailableDescription") : "This collection couldn’t be loaded. Please try again shortly."}</p>
            <button className="button button-primary" onClick={() => { if (spotlightCollection === "featured") window.location.reload(); else setSpotlightRefreshVersion(current => current + 1); }}>{t("retry")}</button>
          </> : spotlightCollection === "featured" && catalogue.length === 0 ? <>
            <Store size={30} />
            <h3>{t("emptyCatalogueTitle")}</h3>
            <p>{t("emptyCatalogueDescription")}</p>
            <Link href="/seller/onboarding" className="button button-primary">{t("startSelling")}</Link>
          </> : <>
            <Search size={30} />
            <h3>{t("noMatches")}</h3>
            <p>{t("tryAnother")}</p>
            {search.trim() && <button className="button button-primary" onClick={() => void askAssistant(search)}><Sparkles size={16}/>{language === "fr" ? "Demander à l’IA de m’aider" : language === "tw" ? "Ma AI boa me" : "Ask AI to help me find it"}</button>}
            {activeCollectionHasMore && <button className="button button-primary" onClick={() => void (spotlightCollection === "featured" ? loadMoreProducts() : loadMoreSpotlightProducts())} disabled={spotlightCollection === "featured" ? catalogueLoadingMore : spotlightLoadingMore}>{(spotlightCollection === "featured" ? catalogueLoadingMore : spotlightLoadingMore) ? t("loadingMore") : t("loadMoreResults")}</button>}
            <button className="button button-primary" onClick={resetFilters}>{t("showAll")}</button>
          </>}
        </div>}
      </section>


      {(() => {
        const sponsoredAds = activeAdCampaigns.filter(c => ["sponsored_product", "category_feature"].includes(c.placement) && c.creativeUrl);
        const videoAds = activeAdCampaigns.filter(c => c.placement === "dedicated_video" && /\.(mp4|webm|mov)(?:[?#]|$)/i.test(c.creativeUrl));
        const safeDestination = (url: string) => { try { const parsed = new URL(url); return ["https:", "http:"].includes(parsed.protocol) ? parsed.toString() : "/advertise"; } catch { return "/advertise"; } };
        const destination = (c: typeof activeAdCampaigns[number]) => safeDestination(c.destinationUrl);
        const promoSlotCount = HOMEPAGE_PROMOTION_SLOT_COUNT;
        const safeSponsoredAdIndex = sponsoredAdIndex % promoSlotCount;
        const currentSponsoredAd = sponsoredAds[safeSponsoredAdIndex] ?? null;
        const catalogueCount = catalogue.length;
        const safeCatalogueIndex = catalogueCount > 0 ? sponsoredAdIndex % catalogueCount : 0;
        const currentCatalogueProduct = catalogue[safeCatalogueIndex];
        const featuredStores = activeAdCampaigns.filter(c => c.placement === "brand_store" && c.creativeUrl).slice(0, 5);
        const seasonalCampaign = activeAdCampaigns.find(c => c.placement === "festival_takeover" && c.creativeUrl) ?? null;
        if (!sponsoredAds.length && !catalogue.length && !videoAds.length && !featuredStores.length && !seasonalCampaign) return null;
        return <section className="homepage-paid-promotions container" aria-label="Additional paid promotions">
                    {(sponsoredAds.length > 0 || catalogue.length > 0 || videoAds.length > 0) && <div className="campaign-content-grid">
            {(sponsoredAds.length > 0 || catalogue.length > 0) && <section className="campaign-sponsored-section" aria-label={t("promotedProducts")}>
              <div className="campaign-section-heading"><h2>{sponsoredAds.length ? <>{t("promotedProducts")} <span>{t("sponsored")}</span></> : <>{t("discoverProducts")} <span>{t("marketplace")}</span></>}</h2><Link href={sponsoredAds.length ? "/advertise" : "#products"}>{sponsoredAds.length ? t("viewMore") : t("viewProducts")} <ArrowRight size={13}/></Link></div>
              {currentSponsoredAd ? <div className="campaign-sponsored-carousel"><AdvertisingTrackedLink href={destination(currentSponsoredAd)} campaignId={currentSponsoredAd.id} className="campaign-sponsored-product campaign-sponsored-slide" key={currentSponsoredAd.id}><span className="campaign-sponsored-image"><Image src={currentSponsoredAd.creativeUrl} alt={currentSponsoredAd.name} fill sizes="(max-width: 760px) 90vw, 520px" unoptimized/><span className="campaign-ad-tag">Ad</span></span><strong>{currentSponsoredAd.name}</strong><small>{t("sponsoredPlacement")}</small></AdvertisingTrackedLink>{<div className="campaign-sponsored-controls"><span>Promotion {safeSponsoredAdIndex + 1} of {promoSlotCount}</span><div className="campaign-carousel-controls"><button type="button" aria-label="Previous sponsored promotion" onClick={() => setSponsoredAdIndex(index => (index - 1 + promoSlotCount) % promoSlotCount)}>‹</button><button type="button" aria-label="Next sponsored promotion" onClick={() => setSponsoredAdIndex(index => (index + 1) % promoSlotCount)}>›</button></div></div>}</div> : safeSponsoredAdIndex >= sponsoredAds.length ? <div className="campaign-sponsored-carousel campaign-slot-placeholder"><Link href="/advertise" className="campaign-sponsored-product campaign-sponsored-slide"><span className="campaign-sponsored-image"><Image src="/assets/product-image-placeholder.svg" alt="Kejetia Market promotion placeholder" fill sizes="(max-width: 760px) 90vw, 520px" unoptimized/></span><strong>Promote your brand on Kejetia Market</strong><small>Placeholder slot · awaiting an approved promotion</small></Link></div> : currentCatalogueProduct ? <div className="campaign-sponsored-carousel campaign-catalogue-fallback"><button type="button" className="campaign-sponsored-product campaign-catalogue-product campaign-sponsored-slide" key={currentCatalogueProduct.id} onClick={() => { setSelectedProduct(currentCatalogueProduct); setActivePhoto(0); setSelectedSize(""); setSelectedColor(""); }}><span className="campaign-sponsored-image"><MarketplaceImage src={currentCatalogueProduct.image} alt={currentCatalogueProduct.name}/></span><strong>{currentCatalogueProduct.name}</strong><small>{currentCatalogueProduct.category} · {ghanaCedis(productPricing(currentCatalogueProduct).price)}</small></button>{catalogueCount > 1 && <div className="campaign-sponsored-controls"><span>Product {safeCatalogueIndex + 1} of {catalogueCount}</span><div className="campaign-carousel-controls"><button type="button" aria-label="Previous marketplace product" onClick={() => setSponsoredAdIndex(index => (index - 1 + catalogueCount) % catalogueCount)}>‹</button><button type="button" aria-label="Next marketplace product" onClick={() => setSponsoredAdIndex(index => (index + 1) % catalogueCount)}>›</button></div></div>}</div> : <div className="campaign-products-empty"><ShoppingBag size={22}/><strong>{t("promotedWillAppear")}</strong><span>{t("approvedPlacements")}</span><Link href="#products">{t("browseProducts")} <ArrowRight size={14}/></Link></div>}
            </section>}
            {videoAds.length > 0 && <section className="campaign-video-section" aria-label={t("dedicatedVideo")}>
              <div className="campaign-section-heading"><h2><span className="campaign-video-icon">▶</span> {t("videoAds")} <span>Ad</span></h2><Link href="/advertise">View all <ArrowRight size={13}/></Link></div>
              {videoAds.length ? (() => { const currentVideoAd = videoAds[videoAdIndex % videoAds.length]; return <div className="campaign-video-layout">
                <div className="campaign-video-feature" key={currentVideoAd.id}>
                  <video src={currentVideoAd.creativeUrl} className="campaign-video-player"
                    autoPlay muted playsInline preload="auto" controls
                    aria-label={currentVideoAd.name}
                    onError={advanceVideoAd}
                    onEnded={advanceVideoAd}
                    onLoadedMetadata={event => {
                      const video = event.currentTarget;
                      if (Number.isFinite(video.duration) && video.duration > 15) video.currentTime = 15;
                    }}
                    onTimeUpdate={event => {
                      if (event.currentTarget.currentTime >= 15) advanceVideoAd();
                    }}
                    onPlay={() => { videoAdAdvanceLock.current = false; }}
                    onStalled={advanceVideoAd}
                  />
                  <div className="campaign-video-feature-meta"><div><strong>{currentVideoAd.name}</strong><span className="campaign-ad-tag">Sponsored</span></div><AdvertisingTrackedLink href={destination(currentVideoAd)} campaignId={currentVideoAd.id} className="campaign-video-visit">Visit advertiser <ArrowUpRight size={14}/></AdvertisingTrackedLink></div>
                  {videoAds.length > 1 && <small className="campaign-video-position">Video {(videoAdIndex % videoAds.length) + 1} of {videoAds.length} · Next video plays automatically</small>}
                </div>
                <aside className="campaign-video-recommended" aria-label="Recommended video ads">
                  <h3>Recommended</h3>
                  <div className="campaign-video-recommended-list">
                    {videoAds.map((ad, index) => <button type="button" className={index === videoAdIndex % videoAds.length ? "campaign-video-recommendation is-active" : "campaign-video-recommendation"} key={ad.id} onClick={() => setVideoAdIndex(index)} aria-pressed={index === videoAdIndex % videoAds.length}>
                      <span className="campaign-video-recommendation-preview"><video src={ad.creativeUrl} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true"/><span>▶</span></span>
                      <span className="campaign-video-recommendation-copy"><strong>{ad.name}</strong><small>{index === videoAdIndex % videoAds.length ? "Now playing" : "Sponsored video"}</small></span>
                    </button>)}
                  </div>
                </aside>
              </div>; })() : <div className="campaign-video-empty"><span className="campaign-video-play">▶</span><strong>{t("dedicatedVideo")}</strong><span>{t("approvedVideos")}</span><Link href="/advertise">{t("promoteVideo")} <ArrowUpRight size={14}/></Link></div>}
          </section>}
          </div>}
          {featuredStores.length > 0 && <section id="featured-stores" className="campaign-brand-spotlight" aria-label="Sponsored brand and seller spotlight">
            <div className="campaign-section-heading"><div><h2><Store size={21}/> Featured Stores <span>Sponsored</span></h2><p>Discover brands and sellers on Kejetia Market.</p></div><Link href="/advertise">Advertise your store <ArrowRight size={15}/></Link></div>
            <div className="campaign-brand-grid">
              {featuredStores.length ? featuredStores.map(store => <AdvertisingTrackedLink href={destination(store)} campaignId={store.id} className="campaign-brand-card" key={store.id}><span className="campaign-brand-image"><Image src={store.creativeUrl} alt={store.name} fill sizes="(max-width: 760px) 44vw, 180px" unoptimized/></span><strong>{store.name}</strong><small>Sponsored store</small><span className="campaign-brand-cta">Visit store <ArrowRight size={13}/></span></AdvertisingTrackedLink>) : <Link href="/advertise" className="campaign-brand-empty"><Store size={26}/><strong>Your brand could appear here</strong><span>Book a sponsored store spotlight on Kejetia Market.</span><b>Advertise your store <ArrowRight size={14}/></b></Link>}
            </div>
          </section>}
          {(() => {
            const campaign = activeAdCampaigns.find(c => c.placement === "festival_takeover" && c.creativeUrl)!;
            if (!campaign) return null;
            return <section className="campaign-seasonal-banner has-campaign" aria-label="Seasonal paid campaign">
              <AdvertisingTrackedLink href={destination(campaign)} campaignId={campaign.id} className="campaign-seasonal-content"><Image src={campaign.creativeUrl} alt={campaign.name} fill sizes="100vw" unoptimized/><span className="campaign-seasonal-shade"/><span className="campaign-seasonal-copy"><small>SEASONAL CAMPAIGN · SPONSORED</small><strong>{campaign.name}</strong><span>{campaign.creativeText || "Explore seasonal offers on Kejetia Market."}</span><b>Shop now <ArrowRight size={15}/></b></span></AdvertisingTrackedLink>
            </section>;
          })()}
        </section>;
      })()}

      <section className="category-rail" aria-label="Quick shop by category">
        <div className="category-rail-inner">
          <div className="category-rail-carousel-shell" aria-label="Scrollable product categories">
            <button type="button" className="category-rail-arrow" aria-label={t("scrollCategoriesBack")} onClick={() => { pauseCategoryRailTemporarily(); categoryRailRef.current?.scrollBy({left:-240,behavior:"smooth"}); }}>‹</button>
            <div id="category-rail-track" ref={categoryRailRef} className="category-rail-track" onPointerDown={() => setCategoryRailPaused(true)} onPointerUp={pauseCategoryRailTemporarily} onPointerCancel={pauseCategoryRailTemporarily} onTouchStart={() => setCategoryRailPaused(true)} onTouchEnd={pauseCategoryRailTemporarily} onTouchCancel={pauseCategoryRailTemporarily} onMouseEnter={() => setCategoryRailPaused(true)} onMouseLeave={() => setCategoryRailPaused(false)} onFocus={() => setCategoryRailPaused(true)} onBlur={() => setCategoryRailPaused(false)}>
              {categories.map((category) => { const Icon = iconMap[category.icon] || ShoppingBag; return <button key={"rail-"+category.name} className={activeCategory === category.name ? "category-rail-card active" : "category-rail-card"} onClick={() => {const nextCategory = activeCategory === category.name ? "All" : category.name;setActiveCategory(nextCategory);refreshCatalogueWithFilters({}, search, nextCategory, activeBusinessType);document.getElementById("products")?.scrollIntoView({behavior:"smooth"});}}><Icon size={17}/><span>{categoryName(category.name)}</span></button>; })}
            </div>
            <button type="button" className="category-rail-arrow" aria-label={t("scrollCategoriesForward")} onClick={() => { pauseCategoryRailTemporarily(); categoryRailRef.current?.scrollBy({left:240,behavior:"smooth"}); }}>›</button>
          </div>
        </div>
      </section>



      {selectedProduct && (() => {
        const detail = selectedProduct!;
        const imageValue = detail.images;
        const imageList = (Array.isArray(imageValue) ? imageValue : []) as string[];
        const photos = Array.from(new Set((imageList.length > 0 ? imageList : [detail.image ?? ""]).filter((photo): photo is string => typeof photo === "string" && photo.trim().length > 0))).slice(0,5);
        const photoIndex = typeof activePhoto === "number" && Number.isFinite(activePhoto) ? activePhoto : 0;
        const mainPhoto = photos[Math.min(photoIndex, Math.max(photos.length - 1, 0))] ?? detail.image ?? "";
        const stock = detail.stock;
        const stockNumber: number = Number(stock ?? 0);
        const hasStockCount = typeof stock === "number" && Number.isFinite(stockNumber);
        const stockCount = Number.isFinite(stockNumber) ? Math.max(0, Math.floor(stockNumber)) : 0;

        const sizes = detail.sizes || detail.options?.size || []; 
        const colors = detail.colors || detail.options?.color || [];
        return <div className="product-modal-backdrop" role="presentation" onClick={() => setSelectedProduct(null)}>
          <section className="product-modal" role="dialog" aria-modal="true" aria-label={detail.name} onClick={(event) => event.stopPropagation()}>
            <button className="product-modal-close" onClick={() => setSelectedProduct(null)} aria-label={t("closeProductDetails")}><X /></button>
            <div className="detail-grid">
              <div className="detail-gallery"><div className="detail-main-image"><MarketplaceImage src={mainPhoto} alt={detail.name} /></div>
                {photos.length>1 && <div className="detail-thumbnails">{photos.map((photo,index)=><button className={activePhoto===index?"active":""} key={photo+index} onClick={()=>setActivePhoto(index)} aria-label={`${t("viewPhoto")} ${index+1}`}><MarketplaceImage src={photo} alt={`${detail.name} ${t("productPhoto")} ${index+1}`}/></button>)}</div>}
                <p className="detail-photo-caption">{t("productPhoto")} {Math.min(photoIndex+1,photos.length)} of {photos.length} · {t("upToFivePhotos")}</p>
              </div>
              <div className="detail-summary"><span className="product-category">{detail.category}</span><h2>{detail.name}</h2>{(detail as typeof detail & { storeName?: string }).storeName?.trim() && <p className="detail-seller"><Store size={15}/> {(detail as typeof detail & { storeName?: string }).storeName}</p>}
                <p className="detail-market-brand"><Image src="/kejetia-logo-square-512.png" alt="" width={28} height={28} sizes="28px" quality={75} unoptimized /> {t("listedOnKejetia")}</p>
                <div className="detail-rating">{(detail.reviews || 0) > 0 && (detail.rating || 0) > 0 ? <><Star size={18} fill="currentColor"/><b>{(detail.rating || 0).toFixed(1)}/5</b><span>{detail.reviews} ratings/reviews</span></> : <span>{t("noReviews")}</span>}<a href="#detail-reviews">{t("readReviews")}</a></div>
                <div className="detail-price">{ghanaCedis(productPricing(detail).price)} {productPricing(detail).hasDiscount && <del>{ghanaCedis(productPricing(detail).listPrice)}</del>} {productPricing(detail).hasDiscount && <span className="detail-discount-label">{productPricing(detail).discountPercent}% off</span>}</div>
                {activePromotionLabel(detail.promotion) && <span className="detail-badge">{activePromotionLabel(detail.promotion)}</span>}{!activePromotionLabel(detail.promotion) && detail.badge && <span className="detail-badge">{detail.badge}</span>}
                <p className="detail-description">{detail.description || t("productDescriptionMissing")}</p>
                {sizes.length>0 && <fieldset className="variant-field"><legend>{t("chooseSize")}</legend><div className="variant-options">{sizes.map((size:string)=><button type="button" className={selectedSize===size?"selected":""} key={size} onClick={()=>setSelectedSize(size)}>{size}</button>)}</div></fieldset>}
                {colors.length>0 && <fieldset className="variant-field"><legend>{t("chooseColour")}</legend><div className="variant-options">{colors.map((color:string)=><button type="button" className={selectedColor===color?"selected":""} key={color} onClick={()=>setSelectedColor(color)}>{color}</button>)}</div></fieldset>}
                <div className="detail-facts"><span><b>{t("availabilityLabel")}</b>{hasStockCount ? (stockCount > 0 ? `${stockCount} in stock` : t("outOfStockNow")) : t("checkAvailability")}</span><span><b>{t("condition")}</b>{detail.condition||t("vendorSpecified")}</span><span><b>{t("warranty")}</b>{detail.warranty||t("asStatedVendor")}</span><span><b>{t("delivery")}</b>{detail.shippingInfo||t("deliveryCheckout")}</span></div>
                <section className="vendor-contact-panel" aria-label="Arrange purchase directly with seller">
                  <h3>{t("contactSellerHeading")}</h3>
                  <p>{t("contactSellerInstruction")}</p>
                  <div className="conversation-starters-wrap">
                    <p className="conversation-starters-label">{language === "tw" ? "Nsɛm a wobɛtumi abisa" : language === "fr" ? "Questions suggérées" : "Suggested questions"}</p>
                    <div
                      className="conversation-starters-rail"
                      ref={conversationStarterRailRef}
                      role="region"
                      aria-label={language === "tw" ? "Nsɛm a wobɛtumi abisa adetɔnfoɔ" : language === "fr" ? "Questions à poser au vendeur" : "Suggested questions for the seller"}
                      onMouseEnter={() => { conversationStarterPauseRef.current = true; }}
                      onMouseLeave={() => {
                        if (!conversationStarterDragRef.current.moved) conversationStarterPauseRef.current = false;
                      }}
                      onFocusCapture={() => { conversationStarterPauseRef.current = true; }}
                      onBlurCapture={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) conversationStarterPauseRef.current = false;
                      }}
                      onTouchStart={() => { conversationStarterPauseRef.current = true; }}
                      onTouchEnd={() => { conversationStarterPauseRef.current = false; }}
                      onMouseDown={(event) => {
                        if (event.button !== 0) return;
                        const rail = conversationStarterRailRef.current;
                        if (!rail) return;
                        conversationStarterSuppressClickRef.current = false;
                        conversationStarterDragRef.current = { x: event.clientX, left: rail.scrollLeft, moved: false };
                        conversationStarterPauseRef.current = true;
                      }}
                      onMouseMove={(event) => {
                        const drag = conversationStarterDragRef.current;
                        const rail = conversationStarterRailRef.current;
                        if (!rail || !(event.buttons & 1)) return;
                        if (Math.abs(event.clientX - drag.x) > 5) drag.moved = true;
                        if (drag.moved) rail.scrollLeft = drag.left - (event.clientX - drag.x);
                      }}
                      onMouseUp={() => {
                        conversationStarterSuppressClickRef.current = conversationStarterDragRef.current.moved;
                        conversationStarterDragRef.current.moved = false;
                        conversationStarterPauseRef.current = false;
                      }}
                    >
                      {conversationStarters.map((starter) => (
                        <a
                          className="conversation-starter-chip"
                          key={starter}
                          href={"/messages?productId=" + encodeURIComponent(detail.id) + "&suggestion=" + encodeURIComponent(starter)}
                          onClick={(event) => {
                            if (conversationStarterSuppressClickRef.current) {
                              event.preventDefault();
                              conversationStarterSuppressClickRef.current = false;
                            }
                          }}
                        >{starter}</a>
                      ))}
                    </div>
                  </div>
                  {vendorContact?.phone && <p className="vendor-contact-phone"><Phone size={15}/> <a href={"tel:" + (vendorContact?.phone ?? "")}>{vendorContact?.phone}</a></p>}
                  <div className="vendor-contact-actions">
                    {vendorContact?.phone && <a className="button button-primary" href={"tel:" + (vendorContact?.phone ?? "")}><Phone size={16}/> {t("callSeller")}</a>}
                    {vendorContact?.whatsappPhone && <a className="button button-soft" href={"https://wa.me/" + (vendorContact?.whatsappPhone ?? "").replace(/\D/g, "")} target="_blank" rel="noopener noreferrer"><MessageCircle size={16}/> {t("whatsappSeller")}</a>}
                    <a className="button button-soft" href={"/messages?productId=" + encodeURIComponent(detail.id)}><MessageCircle size={16}/> {t("messageSeller")}</a>
                    {!vendorContact?.phone && !vendorContact?.whatsappPhone && <p role="status">Seller contact details are not available for this listing yet.</p>}
                  </div>
                </section>
                <button className="detail-save" onClick={()=>toggleWishlist(detail.id)}><Heart size={16} fill={wishlist.includes(detail.id)?"currentColor":"none"}/>{wishlist.includes(detail.id)?t("savedWishlist"):t("saveWishlist")}</button>
              </div>
            </div>
            <div id="detail-reviews" className="detail-reviews"><div className="section-head"><div><span className="section-kicker">{t("customerFeedback")}</span><h3>{t("ratingsReviews")}</h3><p>{(detail.reviews || 0) > 0 && (detail.rating || 0) > 0 ? `${(detail.rating || 0).toFixed(1)} ${t("outOfFive")} · ${detail.reviews} ${t("ratingsReviewsCount")}` : t("noReviews")}</p></div></div>
              <p className="review-note">{(detail.reviews || 0) > 0 ? t("listingRatingsOnly") : t("noPublishedReviews")}</p>
            </div>
            <section className="similar-products" aria-label={t("similarProducts")}>
              <div className="section-head"><div><span className="section-kicker">YOU MAY ALSO LIKE</span><h3>{t("similarProducts")}</h3><p>{t("moreFinds")}</p></div></div>
              <div className="similar-products-grid">
                {catalogue.filter((candidate) => candidate.id !== detail.id).map((candidate) => ({
                  product: candidate,
                  score: Number(candidate.category === detail.category) * 3 + Number(Boolean(candidate.brand && detail.brand && candidate.brand.toLowerCase() === detail.brand.toLowerCase())) * 2 + Number(Boolean(candidate.seller && detail.seller && candidate.seller === detail.seller))
                })).sort((a,b) => b.score-a.score).slice(0,4).map(({product:candidate}) => {
                  const candidateDiscount = productPricing(candidate).discountPercent;
                  return <button type="button" className="similar-product-card" key={candidate.id} onClick={() => {setSelectedProduct(candidate as typeof selectedProduct);setActivePhoto(0);setSelectedSize("");setSelectedColor("");}}>
                    <span className="similar-product-image"><MarketplaceImage src={candidate.image} alt={candidate.name} loading="lazy"/>{candidateDiscount>0 && <span className="similar-product-discount">{candidateDiscount}% OFF</span>}</span>
                    <span className="similar-product-info"><b>{candidate.name}</b><span className="similar-product-price">{ghanaCedis(productPricing(candidate).price)} {productPricing(candidate).hasDiscount && <del>{ghanaCedis(productPricing(candidate).listPrice)}</del>}</span><small>{(candidate.reviews || 0) > 0 && (candidate.rating || 0) > 0 ? <><Star size={12} fill="currentColor"/> {(candidate.rating || 0).toFixed(1)} · {candidate.reviews} reviews</> : "New listing"}</small></span>
                  </button>;
                })}
              </div>
            </section>
          </section>
        </div>;
      })()}
      


      
<footer id="help" className="footer footer-premium kejetia-approved-footer">
  <div className="container kejetia-footer-main">
    <section className="kejetia-footer-brand" aria-label="Kejetia Online Mall">
      <div className="footer-brand-name" role="img" aria-label="Kejetia Online Mall"><span className="footer-brand-kejetia">KEJETIA</span> <span className="footer-brand-market">ONLINE</span><span className="footer-brand-tagline">MALL</span></div>
      <p>Discover quality finds from Ghanaian businesses and connect directly with vendors.</p>
      <div className="kejetia-footer-social">
        <h2>{t("socialMedia")}</h2>
        <div className="kejetia-footer-social-icons" role="group" aria-label={t("socialMedia")}>
          <a href="https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp support" title="WhatsApp"><img src="https://cdn.simpleicons.org/whatsapp/25D366" alt="WhatsApp logo" width="20" height="20" loading="lazy" /></a>
          <span role="img" aria-label="Facebook" title="Facebook"><img src="https://cdn.simpleicons.org/facebook/1877F2" alt="Facebook logo" width="20" height="20" loading="lazy" /></span>
          <span role="img" aria-label="X" title="X"><img src="https://cdn.simpleicons.org/x/FFFFFF" alt="X logo" width="18" height="18" loading="lazy" /></span>
          <a href="https://www.tiktok.com/@kejetia.online.ma?is_from_webapp=1&sender_device=pc" target="_blank" rel="noopener noreferrer" aria-label="TikTok" title="TikTok"><img src="https://cdn.simpleicons.org/tiktok/FFFFFF" alt="TikTok logo" width="20" height="20" loading="lazy" /></a>
          <span role="img" aria-label="Instagram" title="Instagram"><img src="https://cdn.simpleicons.org/instagram/E4405F" alt="Instagram logo" width="20" height="20" loading="lazy" /></span>
          <span role="img" aria-label="LinkedIn" title="LinkedIn"><img src="https://cdn.simpleicons.org/linkedin/0A66C2" alt="LinkedIn logo" width="20" height="20" loading="lazy" /></span>
        </div>
      </div>
    </section>
    <section className="kejetia-footer-column" aria-labelledby="kejetia-footer-customer">
      <h2 id="kejetia-footer-customer">Customer support</h2>
      <Link href="/help">Help centre</Link>
      <Link href="/legal/support-policy">Customer support</Link>
      <Link href="/orders">Track an order</Link>
      <Link href="/legal/returns">Returns &amp; refunds</Link>
      <Link href="mailto:support@kejetiaonlinemall.com">Contact us</Link>
    </section>
    <section className="kejetia-footer-column" aria-labelledby="kejetia-footer-vendors">
      <h2 id="kejetia-footer-vendors">Vendor resources</h2>
      <Link href="/seller/register">Become a vendor</Link>
      <Link href="/seller-guide">Vendor guide</Link>
      <Link href="/seller-policies">Vendor policies</Link>
      <Link href="/advertiser/signup">Promotion services</Link>
      <Link href="/seller">Vendor workspace</Link>
    </section>
    <section className="kejetia-footer-column kejetia-footer-payment-column" aria-labelledby="kejetia-footer-payment">
      <h2 id="kejetia-footer-payment">We accept</h2>
      <p className="kejetia-footer-payment-copy">Available payment providers and local payment options</p>
      <div className="kejetia-footer-payments" aria-label="Configured payment providers and methods">
        <span className="kejetia-payment-logo kejetia-payment-paystack" role="img" aria-label="Paystack"><b>paystack</b></span>
        <span className="kejetia-payment-logo kejetia-payment-flutterwave" role="img" aria-label="Flutterwave"><b>flutterwave</b></span>
        <span className="kejetia-payment-logo kejetia-payment-mtn" role="img" aria-label="MTN Mobile Money"><b>MTN</b><small>MoMo</small></span>
        <span className="kejetia-payment-logo kejetia-payment-telecel" role="img" aria-label="Telecel Cash"><b>Telecel</b><small>Cash</small></span>
        <span className="kejetia-payment-logo kejetia-payment-at" role="img" aria-label="AT Money"><b>AT</b><small>Money</small></span>
        <span className="kejetia-payment-logo kejetia-payment-visa" role="img" aria-label="Visa"><b>VISA</b></span>
        <span className="kejetia-payment-logo kejetia-payment-mastercard" role="img" aria-label="Mastercard"><i></i><i></i><b>mastercard</b></span>
      </div>
      <Link href="/policies">Payment and platform policies</Link>
    </section>
    <section className="kejetia-footer-newsletter" aria-labelledby="kejetia-footer-newsletter-title">
      <h2 id="kejetia-footer-newsletter-title">Stay in the loop</h2>
      <p>Get marketplace news, new features and promotional updates.</p>
      <p className="kejetia-newsletter-contact">Newsletter sign-up is not available yet. Contact support for marketplace updates.</p>
      <a className="kejetia-newsletter-email-link" href="mailto:support@kejetiaonlinemall.com?subject=Newsletter%20updates">Contact support about updates</a>
      <small>No subscription is created by clicking this link.</small>
    </section>
  </div>
  <div className="container kejetia-footer-bottom">
    <span>© {new Date().getFullYear()} Kejetia Online Mall. {t("allRightsReserved")}</span>
    <nav aria-label="Legal links"><Link href="/policies">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/cookies">Cookie preferences</Link></nav>
  </div>
</footer>


      {notice && <div role="status" className="toast"><span>{notice}</span><button aria-label={t("closeMessage")} onClick={() => setNotice("")}><X size={16} /></button></div>}
      <nav className="mobile-bottom-nav" aria-label="Account and marketplace shortcuts">
        <Link
          href={accountAuthLoading ? "/account" : isAuthenticated ? "/account?section=profile" : "/account"}
          aria-label={isAuthenticated ? "Profile" : "Sign in"}
          title={isAuthenticated ? (fullName || "Profile") : "Sign in"}
        >
          {isAuthenticated && profilePhotoUrl
            ? <Image className="mobile-bottom-profile-photo" src={profilePhotoUrl} alt="" width={26} height={26} unoptimized />
            : <UserRound aria-hidden="true" />}
          <span>{isAuthenticated ? "Profile" : "Sign in"}</span>
        </Link>
        <Link href={accountAuthLoading || isAuthenticated ? "/messages" : "/account?returnTo=%2Fmessages&authReason=messages"} aria-label={messagesUnreadCount > 0 ? `Messages, ${messagesUnreadCount} unread` : "Messages"}>
          <span className="mobile-bottom-nav-icon-wrap"><MessageCircle aria-hidden="true" />{messagesUnreadCount > 0 && <i className="mobile-bottom-unread-badge">{messagesUnreadCount > 99 ? "99+" : messagesUnreadCount}</i>}</span>
          <span>Messages</span>
        </Link>
        <div className="notification-wrap mobile-bottom-notification-trigger">
          <button type="button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => {
            if (!isAuthenticated) {
              window.location.assign("/account?returnTo=%2F%3Fnotifications%3D1&authReason=notifications");
              return;
            }
            setNotificationsOpen(value => !value);
            setSavedOpen(false);
            pinnedDropdownsRef.current.delete("wishlistMenu");
            setHeaderFiltersOpen(false);
            pinnedDropdownsRef.current.delete("filters");
            setSavedOpen(false); pinnedDropdownsRef.current.delete("wishlistMenu");
            setHeaderFiltersOpen(false); pinnedDropdownsRef.current.delete("filters");
          }}>
            <span className="mobile-bottom-nav-icon-wrap"><Bell aria-hidden="true" />{notificationsUnreadCount > 0 && <i className="mobile-bottom-unread-badge">{notificationsUnreadCount > 99 ? "99+" : notificationsUnreadCount}</i>}</span><span>Notifications</span>
          </button>
        </div>
        <Link
          href="/?saved=1"
          aria-label="Wishlist"
          onClick={(event) => {
            event.preventDefault();
            if (!isAuthenticated) {
              window.location.assign("/account?returnTo=%2F%3Fsaved%3D1&authReason=saved");
              return;
            }
            pinnedDropdownsRef.current.add("wishlistMenu");
            setSavedOpen(true);
            setNotificationsOpen(false);
            setHeaderFiltersOpen(false);
            pinnedDropdownsRef.current.delete("filters");
            setHeaderFiltersOpen(false); pinnedDropdownsRef.current.delete("filters");
            window.history.replaceState(window.history.state, "", "/?saved=1");
          }}
        >
          <Heart aria-hidden="true" /><span>Wishlist</span>
        </Link>
        <div className="header-filter-wrap mobile-bottom-filter-trigger">
          <button type="button" aria-label="Open product filters" aria-expanded={headerFiltersOpen} onClick={() => {
            toggleDropdownByUser("filters", headerFiltersOpen, setHeaderFiltersOpen);
            setSavedOpen(false);
            pinnedDropdownsRef.current.delete("wishlistMenu");
            if (pinnedDropdownsRef.current.has("filters") && headerFiltersOpen) { pinnedDropdownsRef.current.delete("filters"); setHeaderFiltersOpen(false); pinnedDropdownsRef.current.delete("filters"); }
            else { pinnedDropdownsRef.current.add("filters"); setHeaderFiltersOpen(true); }
            setSavedOpen(false); pinnedDropdownsRef.current.delete("wishlistMenu");
            setNotificationsOpen(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}>
            <SlidersHorizontal aria-hidden="true" /><span>Filter</span>
          </button>
        </div>
      </nav>
    </main>
  );
}


/* Sold-out product card state */
