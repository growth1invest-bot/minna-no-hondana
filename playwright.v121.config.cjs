const base=require('./playwright.v12.config.cjs');
module.exports={...base,testMatch:'**/*v121*.test.cjs',workers:1,
 use:{...base.use,baseURL:'http://127.0.0.1:8777'},
 webServer:{command:'python3 -m http.server 8777 --bind 127.0.0.1',url:'http://127.0.0.1:8777/index-v121.html',reuseExistingServer:!process.env.CI}};
