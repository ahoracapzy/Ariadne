// Writes a realistic demo vault (and optionally a signed update notice) into a data folder.
// Used to take the README screenshots with the real app. Not part of the shipped application.
import { createPrivateKey, sign } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VaultStore } from '../src/main/vault-store';
import { emptyVault, newId, type SectionId, type Vault } from '../src/shared/schema';

const [dir, scenario = 'main', keyFile = ''] = process.argv.slice(2);
if (!dir) throw new Error('usage: seed <dir> <scenario> [privateKey]');

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
const inDays = (n: number) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const add = (v: Vault, id: SectionId, values: Record<string, string>) => v.sections[id].push({ id: newId(), values, updatedAt: daysAgo(5) });

const v = emptyVault('Alex Morgan');
v.createdAt = daysAgo(40);
v.reviewedAt = scenario === 'stale' ? daysAgo(104) : daysAgo(9);
v.lastExportedAt = null;

add(v, 'contacts', { name: 'Jordan Morgan', relationship: 'Partner', phone: '+1 555 0142', email: 'jordan@example.org', priority: 'Call first', why: 'Knows where the grey folder is and can speak to the bank.' });
add(v, 'contacts', { name: 'Priya Nair', relationship: 'Lawyer', phone: '+1 555 0177', priority: 'Call next', why: 'Holds a copy of my will and the property papers.' });
add(v, 'contacts', { name: 'Sam Okafor', relationship: 'Friend', phone: '+1 555 0190', priority: 'Call if needed' });
add(v, 'contacts', { name: 'Dr. Lena Fischer', relationship: 'Doctor', phone: '+1 555 0118', priority: 'Call if needed' });
add(v, 'contacts', { name: 'Neighbour at number 14', relationship: 'Neighbour', priority: 'Call if needed' });
add(v, 'documents', { document: 'Passport', location: 'Grey folder, second drawer of the desk in the study', copies: 'Scan in the family cloud folder', expires: inDays(38) });
add(v, 'documents', { document: 'Property deed', location: 'With our lawyer, Priya Nair', notes: 'The original is not at home.' });
add(v, 'documents', { document: 'Insurance policy', location: 'Blue binder on the bookshelf, labelled "Insurance"', expires: inDays(200) });
add(v, 'documents', { document: 'Existing will', location: 'With our lawyer; a copy is in the grey folder' });
add(v, 'belongings', { item: 'Home safe', location: 'Wardrobe in the bedroom, behind the winter coats', access: 'The key is taped inside the blue book on the study shelf' });
add(v, 'belongings', { item: 'Hardware wallet', location: 'Home safe, inside the black pouch', notes: 'The paper backup is NOT in the same place: it is in the safe-deposit box.' });
add(v, 'belongings', { item: 'Safe-deposit box', location: 'Main Street branch of the credit union', access: 'The key is on the green key ring' });
add(v, 'accounts', { category: 'Bank account', name: 'Main bank (current account)', access: 'Password manager; its master password is in the home safe', helper: 'The Main Street branch can help with the paperwork', afterwards: 'Save the data first', twofactor: 'Codes by text to my main phone; backup codes in the grey folder' });
add(v, 'accounts', { category: 'Crypto wallet', name: 'Hardware wallet (long-term savings)', access: 'Device in the home safe; paper backup in the safe-deposit box', purpose: 'Long-term savings', notes: 'Please do not hurry. Ask Sam Okafor for help before moving anything.' });
add(v, 'accounts', { category: 'Crypto exchange', name: 'Exchange account' });
add(v, 'devices', { device: 'Phone', unlock: 'PIN is in the sealed envelope in the home safe', twofactor: 'Authenticator app on this phone; backup codes in the grey folder' });
add(v, 'devices', { device: 'Laptop', unlock: 'Same envelope as the phone PIN' });
add(v, 'devices', { device: 'Password manager', unlock: 'Master password is on a card in the home safe' });
add(v, 'bills', { name: 'Rent', action: 'Keep paying', frequency: 'Monthly', paidFrom: 'Main bank account, standing order', due: inDays(5) });
add(v, 'bills', { name: 'Streaming subscriptions', action: 'Cancel it', frequency: 'Monthly', paidFrom: 'Credit card' });
add(v, 'bills', { name: 'Domain renewal', action: 'Ask someone to decide', frequency: 'Yearly', due: inDays(21) });
add(v, 'wishes', { topic: 'Pets', details: 'Biscuit, our cat, should stay with Jordan. His vet is on Elm Street and the records are in the blue binder.' });
add(v, 'wishes', { topic: 'Messages to loved ones', details: 'There is a letter for each of you in the grey folder.' });

if (scenario === 'pdf') {
  v.access = { where: 'USB stick in the desk drawer; copy in the safe-deposit box', keeper: 'Sealed envelope with my lawyer, Priya Nair', helper: 'My brother Sam' };
  v.familyKeys = { createdAt: daysAgo(2), needed: 3, total: 5 };
  v.legacy = { apple: { done: true, who: 'Jordan Morgan', where: 'Printed access key in the home safe' }, google: { done: true, who: 'Jordan Morgan and Sam Okafor' }, passwords: { done: true, where: 'Emergency kit printed, in the grey folder' } };
}

async function main() {
const store = new VaultStore(dir!);
mkdirSync(dir!, { recursive: true });
await store.init();
await store.create(v, scenario === 'locked' || scenario === 'secure' ? 'harbor lantern winter orchard' : null);

if ((scenario === 'update' || scenario === 'required' || scenario === 'remind') && keyFile) {
  const published = daysAgo(30);
  const payload = JSON.stringify({
    schema: 1,
    seq: 100,
    published_at: published,
    latest_version: '1.1.0',
    min_version: '1.1.0',
    notice_days: 2,
    enforce_after_days: 10,
    title: 'Version 1.1.0 is available',
    notes: ['Cleaner printed guide with a contents list.', 'Better warnings when a note looks like a password.', 'Faster start-up and small fixes to backup and restore.'],
    download_url: 'https://github.com/ahoracapzy/Ariadne/releases/latest',
  });
  const signature = sign(null, Buffer.from(payload), createPrivateKey(readFileSync(keyFile))).toString('base64');
  const raw = JSON.stringify({ alg: 'ed25519', payload, signature });
  // The 10 days count from the first time this computer saw the update, so the demo says when that was.
  const pendingSince = scenario === 'required' ? daysAgo(11) : daysAgo(3);
  const lastPromptAt = scenario === 'remind' ? null : new Date().toISOString();
  writeFileSync(join(dir!, 'update-state.json'), JSON.stringify({ raw, highestSeq: 100, lastCheckedAt: new Date().toISOString(), pendingSince, lastPromptAt }));
}
console.log(`seeded ${scenario} -> ${dir}`);
}
void main();
