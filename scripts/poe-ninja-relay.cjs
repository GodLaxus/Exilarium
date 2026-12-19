'use strict';
// Developer-only localhost command. Always serves the sole release UI.
const path=require('node:path');
const relay=require('../browser-build/scripts/poe-ninja-relay.cjs');
const html=path.join(__dirname,'..','browser-build','index.html');
if(require.main===module)relay.startRelay({html});
module.exports={...relay,makeRelay:(options={})=>relay.makeRelay({html,...options})};
