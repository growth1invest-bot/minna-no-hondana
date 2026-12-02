const base=require('./playwright.v12-connection.config.cjs');
module.exports={...base,testMatch:'**/connection-v121.real.cjs',webServer:{...base.webServer,url:'http://127.0.0.1:8776/index-v121.html'}};
