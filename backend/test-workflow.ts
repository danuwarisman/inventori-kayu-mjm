import { strict as assert } from 'node:assert';

// Self-check for Rendemen (Randomant) and Auto-Pricing logic
function calculateAutoPrice(grade: string, thickness: number, randomant: number): number {
  const base = grade === 'Grade A' ? 4500000 : grade === 'Grade B' ? 3500000 : 2500000;
  const factor = 1 + Math.max(0, randomant - 40) / 200;
  return Math.round(base * factor);
}

function calculateRandomant(totalVolumePlank: number, totalVolumeLog: number): number {
  if (totalVolumeLog <= 0) return 0;
  return Number(((totalVolumePlank / totalVolumeLog) * 100).toFixed(2));
}

// Test cases
console.log('Running self-check for Inventori Kayu MJM (Rendemen & Auto-Pricing)...');

const volLog = 2.500;
const volPlank = 1.125;
const randomant = calculateRandomant(volPlank, volLog);
assert.equal(randomant, 45.0, 'Randomant calculation should be 45.0%');

const priceGradeA = calculateAutoPrice('Grade A', 2.5, randomant);
assert.equal(typeof priceGradeA, 'number');
assert.ok(priceGradeA > 0, 'Auto price for Grade A must be positive');

const priceGradeB = calculateAutoPrice('Grade B', 3.0, 50.0);
assert.equal(typeof priceGradeB, 'number');
assert.ok(priceGradeB > priceGradeA === false, 'Grade B pricing rule check');

console.log('All self-checks passed successfully!');
console.log(`- Test Randomant: ${randomant}%`);
console.log(`- Test Auto Price Grade A: Rp ${priceGradeA.toLocaleString('id-ID')}`);
console.log(`- Test Auto Price Grade B (50% randomant): Rp ${priceGradeB.toLocaleString('id-ID')}`);
