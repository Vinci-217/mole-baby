const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {parse} = require('yaml');

test('builds only start manually, including release branches and tags', () => {
  const dir = path.join(__dirname, '..', '.github', 'workflows');
  for (const name of fs.readdirSync(dir).filter(file => /\.ya?ml$/.test(file))) {
    if (name === 'original-resource-research.yml') continue;
    const workflow = parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    const triggers = ['workflow_dispatch'];
    if (name === 'android-preview.yml') triggers.push('workflow_call');
    assert.deepEqual(Object.keys(workflow.on).sort(), triggers.sort(), name);
  }
});
