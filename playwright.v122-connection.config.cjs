const base=require('./playwright.v121-connection.config.cjs');
process.env.HONDANA_REGRESSION_VERSION='v122';
module.exports={...base,webServer:{...base.webServer,url:'http://127.0.0.1:8776/index-v122.html'}};
