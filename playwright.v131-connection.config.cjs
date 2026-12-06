const base=require('./playwright.v13-connection.config.cjs');
process.env.HONDANA_REGRESSION_VERSION='v131';
module.exports={...base,expect:{...base.expect,timeout:15000},webServer:{...base.webServer,url:'http://127.0.0.1:8776/index-v131.html'}};
