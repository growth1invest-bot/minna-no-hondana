const base=require('./playwright.v13.config.cjs');
process.env.HONDANA_REGRESSION_VERSION='v131';
module.exports={...base,testMatch:[...base.testMatch,'**/variants-v131.test.cjs'],
 webServer:{...base.webServer,url:'http://127.0.0.1:8777/index-v131.html'}};
