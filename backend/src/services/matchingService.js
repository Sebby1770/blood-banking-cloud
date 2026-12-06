const { Donor } = require('../models');
const { COMPATIBILITY, compatibleDonors, matchRank } = require('./bloodMath');

function citiesMatch(a, b) {
  if (!a || !b) return false;
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

/**
 * Find donors compatible with the given recipient blood group.
 * `city` is a preference only — compatible donors in other cities are kept.
 * Sort: same-city first, then matchRank desc, then lastDonatedAt asc.
 */
async function matchDonors({ recipientBloodGroup, city, limit = 10 }) {
  const groups = compatibleDonors(recipientBloodGroup);
  const preferredCity = city ? String(city).trim() : '';

  const donors = await Donor.findAll({
    where: {
      bloodGroup: { $in: groups },
      available: true,
    },
  });

  return donors
    .map((donor) => {
      const json = donor.toJSON();
      json.matchRank = matchRank(donor.bloodGroup, recipientBloodGroup);
      json.sameCity = citiesMatch(donor.city, preferredCity);
      return json;
    })
    .sort((a, b) => {
      if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
      if (b.matchRank !== a.matchRank) return b.matchRank - a.matchRank;
      const aTime = a.lastDonatedAt ? new Date(a.lastDonatedAt).getTime() : 0;
      const bTime = b.lastDonatedAt ? new Date(b.lastDonatedAt).getTime() : 0;
      if (aTime !== bTime) return aTime - bTime;
      return (a.id || 0) - (b.id || 0);
    })
    .slice(0, limit);
}

module.exports = { matchDonors, COMPATIBILITY, compatibleDonors, matchRank };
