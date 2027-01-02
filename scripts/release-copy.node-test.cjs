const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseReleaseCopy,verifyConfirmation}=require('./release-copy.cjs');
const version='1.2.3';
const notes='# v1.2.3 · 小屋更新\n\n- **新版本。** 看书\n- 第二条\n\n# v1.2.2\n- 旧版';
test('only the matching first section supplies client changes and the release body',()=>{
 const copy=parseReleaseCopy(notes,version);
 assert.equal(copy.title,'小屋更新');
 assert.deepEqual(copy.changes,['新版本。 看书','第二条']);
 assert.equal(copy.text,'新版本。 看书\n第二条');
 assert.doesNotMatch(copy.markdown,/旧版/);
 assert.equal(parseReleaseCopy(notes.replaceAll('\n','\r\n'),version).confirmation,copy.confirmation);
});
test('missing, malformed, stale or duplicate release notes stop a release',()=>{
 for(const bad of ['', '# v1.2.3\n', '# v1.2.3\n- <b>hi</b>',notes.replace('1.2.3','1.2.4'),notes.replace('1.2.2','1.2.3'),'# v1.2.3\n- '+'a'.repeat(3001)]){
  assert.throws(()=>parseReleaseCopy(bad,version));
 }
});
test('manual confirmation is bound to release wording, version and workflow ref',()=>{
 const copy=parseReleaseCopy(notes,version);
 assert.throws(()=>verifyConfirmation(copy));
 assert.throws(()=>verifyConfirmation(copy,'true'));
 assert.throws(()=>verifyConfirmation(copy,copy.confirmation,'refs/heads/release/v1.2.4'));
 assert.throws(()=>verifyConfirmation(parseReleaseCopy(notes.replace('看书','阅读'),version),copy.confirmation));
 assert.throws(()=>verifyConfirmation(parseReleaseCopy(notes.replace(version,'1.2.4'),'1.2.4'),copy.confirmation));
 verifyConfirmation(copy,copy.confirmation,'refs/heads/release/v1.2.3');
 verifyConfirmation(copy,copy.confirmation,'refs/tags/v1.2.3');
});
