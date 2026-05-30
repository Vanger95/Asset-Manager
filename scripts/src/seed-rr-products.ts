import { getUncachableStripeClient } from "./stripeClient.js";

async function seedRrProducts() {
  const stripe = await getUncachableStripeClient();

  console.log("Seeding RecruitRank AI Stripe products...");

  // --- Pro Plan ---
  const existingPro = await stripe.products.search({
    query: "name:'RecruitRank Pro' AND active:'true'",
  });

  let proProductId: string;
  if (existingPro.data.length > 0) {
    proProductId = existingPro.data[0].id;
    console.log(`Pro Plan already exists: ${proProductId}`);
  } else {
    const pro = await stripe.products.create({
      name: "RecruitRank Pro",
      description: "500 CV analyses/month, unlimited active jobs, advanced AI insights.",
      metadata: { plan: "pro", tier: "recruitrank" },
    });
    proProductId = pro.id;
    console.log(`Created Pro Plan: ${proProductId}`);

    const proPrice = await stripe.prices.create({
      product: proProductId,
      unit_amount: 9900,
      currency: "usd",
      recurring: { interval: "month" },
      metadata: { plan: "pro" },
    });
    console.log(`Created Pro price $99/mo: ${proPrice.id}`);
  }

  // --- Agency Plan ---
  const existingAgency = await stripe.products.search({
    query: "name:'RecruitRank Agency' AND active:'true'",
  });

  let agencyProductId: string;
  if (existingAgency.data.length > 0) {
    agencyProductId = existingAgency.data[0].id;
    console.log(`Agency Plan already exists: ${agencyProductId}`);
  } else {
    const agency = await stripe.products.create({
      name: "RecruitRank Agency",
      description: "5,000 CV analyses/month, unlimited jobs, priority processing.",
      metadata: { plan: "agency", tier: "recruitrank" },
    });
    agencyProductId = agency.id;
    console.log(`Created Agency Plan: ${agencyProductId}`);

    const agencyPrice = await stripe.prices.create({
      product: agencyProductId,
      unit_amount: 29900,
      currency: "usd",
      recurring: { interval: "month" },
      metadata: { plan: "agency" },
    });
    console.log(`Created Agency price $299/mo: ${agencyPrice.id}`);
  }

  console.log("Done! Products synced via webhooks automatically.");
}

seedRrProducts().catch((err) => {
  console.error(err);
  process.exit(1);
});
