const { Donor } = require('../models');
const { COMPATIBILITY, compatibleDonors, matchRank } = require('./bloodMath');

/**
 * Find donors compatible with the given recipient blood group.
 * Sorted by matchRank desc (exact, then compatible), then lastDonatedAt asc.
 */
async function matchDonors({ recipientBloodGroup, city, limit = 10 }) {
  const groups = compatibleDonors(recipientBloodGroup);

  const where = {
    bloodGroup: { $in: groups },
    available: true,
  };
  if (city) where.city = city;

  const donors = await Donor.findAll({ where });

  return donors
    .map((donor) => {
      const json = donor.toJSON();
      json.matchRank = matchRank(donor.bloodGroup, recipientBloodGroup);
      return json;
    })
    .sort((a, b) => {
      if (b.matchRank !== a.matchRank) return b.matchRank - a.matchRank;
      const aTime = a.lastDonatedAt ? new Date(a.lastDonatedAt).getTime() : 0;
      const bTime = b.lastDonatedAt ? new Date(b.lastDonatedAt).getTime() : 0;
      if (aTime !== bTime) return aTime - bTime;
      return (a.id || 0) - (b.id || 0);
    })
    .slice(0, limit);
}

module.exports = { matchDonors, COMPATIBILITY, compatibleDonors, matchRank };
