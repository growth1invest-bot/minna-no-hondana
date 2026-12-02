const base=require('./playwright.v121.config.cjs');
process.env.HONDANA_REGRESSION_VERSION='v122';
module.exports={...base,
 testMatch:['**/search-v122.test.cjs','**/cloud-v121.test.cjs','**/discovery-v121.test.cjs'],
 webServer:{...base.webServer,url:'http://127.0.0.1:8777/index-v122.html',reuseExistingServer:false}
};
