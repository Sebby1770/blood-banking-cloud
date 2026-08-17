require('dotenv').config();
const app = require('./src/app');
const { sequelize, ensureFulfilledAtColumn } = require('./src/models');
const { backfillLotsFromTotals } = require('./src/services/inventoryService');

const PORT = process.env.PORT || 4000;

(async () => {
  try {
    await sequelize.authenticate();
    await sequelize.sync();
    await ensureFulfilledAtColumn();
    await backfillLotsFromTotals();
    app.listen(PORT, () => {
      console.log(`[blood-bank] API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[blood-bank] Failed to start:', err);
    process.exit(1);
  }
})();
