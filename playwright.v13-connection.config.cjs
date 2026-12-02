const base=require('./playwright.v122-connection.config.cjs');
process.env.HONDANA_REGRESSION_VERSION='v13';
module.exports={...base,webServer:{...base.webServer,url:'http://127.0.0.1:8776/index-v13.html'}};
