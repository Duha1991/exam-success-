import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const adminSource = readFileSync(new URL('./admin.html', import.meta.url), 'utf8');
const exportHelpers = adminSource.match(/function formatExportSubjects\(value\)[\s\S]*?(?=async function orders\(c\))/)?.[0];
assert.ok(exportHelpers, 'Excel export helpers must be present in admin.html');
const context = vm.createContext({});
vm.runInContext(exportHelpers, context);
const buildOrderExportRows = vm.runInContext('buildOrderExportRows', context);

test('exports a new order note once across multiple package rows', () => {
  const result = buildOrderExportRows([{
    order_code: 'EN-TEST-AB12',
    customer_name: 'عميل تجريبي',
    notes: 'يرجى الاتصال قبل التوصيل',
    items: [
      { package_name: 'العادية', grade: 'الصف السادس', subject: 'رياضيات', quantity: 1, unit_price: 3.5 },
      { package_name: 'التوفير', grade: 'الصف السابع', subject: 'علوم', quantity: 1, unit_price: 5.5 }
    ]
  }]);
  assert.equal(result.headers[6], 'ملاحظات العميل');
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0][6], 'يرجى الاتصال قبل التوصيل');
  assert.equal(result.rows[1][6], '');
  assert.equal(result.groups[0], result.groups[1]);
});

test('keeps historical orders without notes exportable', () => {
  const result = buildOrderExportRows([
    { id: 17, order_code: 'OLD-17', customer_name: 'طلب سابق', items: [] },
    { id: 18, order_code: 'NEW-18', notes: 'اتصال بعد العصر', items: [] }
  ]);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0][0], 'OLD-17');
  assert.equal(result.rows[0][6], '');
  assert.equal(result.rows[1][6], 'اتصال بعد العصر');
});

test('server migration is additive and the new order insert persists notes', () => {
  const serverSource = readFileSync(new URL('./server.js', import.meta.url), 'utf8');
  assert.match(serverSource, /ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT ''/);
  assert.match(serverSource, /address,notes,subtotal/);
  assert.match(serverSource, /String\(b\.notes\|\|'\'\)\.trim\(\)\.slice\(0,2000\)/);
  assert.doesNotMatch(serverSource, /DROP COLUMN[^\n]*notes/i);
});
