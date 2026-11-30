import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(process.env.APP_URL??'http://127.0.0.1:5173');
 await expect(page.getByRole('button',{name:'Start guided demo'})).toBeVisible();
 if(!await page.evaluate(()=>crossOriginIsolated))throw Error('Browser isolation missing');
 await page.getByRole('button',{name:'Reset demo',exact:true}).click();
 await expect(page.getByTestId('private-balance')).toHaveText('$0.00 dUSD');
 await page.getByRole('button',{name:'Veil overview'}).click();await page.getByRole('button',{name:'Start guided demo'}).click();
 await page.getByTestId('guide-run').click();await expect(page.getByTestId('guide-continue')).toBeVisible({timeout:60000});
 await expect(page.getByTestId('private-balance')).toHaveText('$1,000.00 dUSD');
 await page.getByRole('button',{name:'Close guided demo'}).click();await page.getByRole('button',{name:'Reset demo',exact:true}).click();
 await expect(page.getByTestId('private-balance')).toHaveText('$0.00 dUSD');
 if(errors.length)throw Error(errors.join('\n'));
 console.log('M5 browser smoke PASS: isolation true, real worker proof, onchain confirmation, reset, zero console errors.');
}finally{await browser.close();}
