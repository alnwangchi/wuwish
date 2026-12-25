const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NextRequest } = require('next/server');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');

// Unit tests use the actual route modules, with the network mocked at fetch.
function compile(file) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file + '.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  const exports = {};
  new Function('exports','require',outputText)(exports, id =>
    id === '@/server/supabase' ? backend : require(id));
  return exports;
}
const backend = compile('server/supabase');
const products = compile('app/api/images/[[...path]]/route');
const banners = compile('app/api/banners/route');
const session = compile('app/api/session/route');
const id = 'a'.repeat(32);
const row = {image_id:id, image_path:'rent/test.jpg', info:{name:'測試'}};
const cookie = { cookie:'wuwish_session=mock' };
const request = (url,method='GET',body,headers={}) => new NextRequest('https://example.org/api/'+url,
  {method,body,headers:{host:'example.org',...headers}});

function api(t, handler) {
  return t.mock.method(global,'fetch',async (url, opts)=>{
    const {hostname,pathname} = new URL(url);
    assert.equal(hostname,'fxxayzfxciqugemtwepo.supabase.co');
    assert.match(opts.headers.get('apikey'),/^sb_publishable_/);
    if (pathname.includes('/object/sign/')) {
      return Response.json(JSON.parse(opts.body).paths.reverse().map(path=>({
        path, signedURL:'/object/sign/wuwish-rent-import/'+path+'?token=temp'
      })));
    }
    const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body;
    return Response.json(handler(pathname,body,opts));
  });
}
test('filters, pagination and private image URLs', async t => {
  const calls = api(t,(url,{q})=>{
    assert.equal(url,'/rest/v1/rpc/catalog_search');
    assert.equal(q.category,'disney');
    assert.equal(q.newest,true);
    assert.equal(q.page_number,2);
    return {results:[row],total_count:150};
  });
  const result = await products.GET(request('images/search?category=disney&newest=true&page_number=2'));
  assert.equal(result.status,200);
  const data = await result.json();
  assert.equal(data.total_count,150);
  assert.ok(data.results[0].image_path.includes('/storage/v1/object/sign/wuwish-rent-import/rent/test.jpg'));
  assert.equal(calls.mock.callCount(),2);
});
test('invalid page, empty result and missing item do not sign objects', async t=>{
  const calls = api(t,()=>({results:[],total_count:0}));
  assert.equal((await products.GET(request('images/search?page_size=101'))).status,400);
  assert.equal((await products.GET(request('images/search?page_number=0'))).status,400);
  assert.equal((await products.GET(request('images/'+id+'?details=true'))).status,404);
  assert.deepEqual(await (await products.GET(request('images/search'))).json(),{results:[],total_count:0});
  assert.equal(calls.mock.callCount(),2);
});
test('detail and raw image requests preserve ID',async t=>{
  api(t,(url,{q})=>{assert.equal(q.image_id,id); return {results:[row],total_count:1};});
  assert.deepEqual((await (await products.GET(request('images/'+id+'?details=true'))).json()).info,row.info);
  assert.equal((await products.GET(request('images/'+id+'.jpg'))).status,307);
});
test('banners preserve order even if signing response is reversed',async t=>{
  api(t,()=>Array.from({length:7},(_,i)=>({key:'banner-'+(i+1),order:i+1,image_path:'banner/'+i+'.png'})));
  const rows = await (await banners.GET()).json();
  assert.equal(rows.length,7);
  assert.ok(rows[0].image.includes('banner/0.png'));
});
test('unauthenticated mutations and legacy account cookies fail closed',async t=>{
  const calls = api(t,()=>{throw Error('Unexpected call');});
  for(const [routes,method,url] of [
    [products,'POST','images/upload'],[products,'PUT','images/'+id],
    [products,'DELETE','images'],[products,'DELETE','images/'+id],
    [banners,'PUT','banners'],[banners,'POST','banners'],[session,'GET','session']
  ]) {
    assert.equal((await routes[method](request(url,method,undefined,{cookie:'account=admin'}))).status,401);
  }
  assert.equal(calls.mock.callCount(),0);
});
test('ordinary accounts cannot publish with user-editable claims', async t=>{
  api(t,()=>({app_metadata:{},user_metadata:{wuwish_admin:true}}));
  assert.equal((await products.DELETE(request('images/'+id,'DELETE',undefined,cookie))).status,403);
});
const admin = {app_metadata:{wuwish_admin:true}};
test('editing metadata without replacing the image', async t=>{
  const calls = api(t,(url,body,opts)=>{
    assert.equal(opts.headers.get('Authorization'),'Bearer mock');
    if(url==='/auth/v1/user')return admin;
    assert.deepEqual(body,{action:'update',payload:{image_id:id,info:{name:'測試',category:'a,b'}}});
    return {image_id:id};
  });
  const form = new FormData();
  form.set('name','測試');
  form.set('category','a,b');
  assert.equal((await products.PUT(request('images/'+id,'PUT',form,cookie))).status,200);
  assert.equal(calls.mock.callCount(),2);
});
test('upload stages a new object before publishing metadata', async t=>{
  const observed = [];
  api(t,(url,body,opts)=>{
    observed.push(url);
    if(url==='/auth/v1/user')return admin;
    if(url.startsWith('/storage/')){
      assert.ok(url.startsWith('/storage/v1/object/wuwish-rent-import/edits/'));
      assert.equal(opts.headers.get('Content-Type'),'image/png');
      assert.ok(body instanceof Uint8Array);
      return {Key:'new'};
    }
    assert.equal(body.action,'create');
    assert.ok(observed[1].endsWith(body.payload.path));
    return {image_id:id};
  });
  const data = new FormData();
  data.set('image',new File([fs.readFileSync(path.join(__dirname,'../src/assets/img/ball_icon.png'))],'upload.png'));
  data.set('name','測試');
  data.set('title','測試');
  data.set('category','disney');
  const response = await products.POST(request('images/upload','POST',data,cookie));
  assert.equal(response.status,200);
  assert.equal(observed.length,3);
});
test('bulk delete uses one transaction, foreign origins are rejected', async t=>{
  const ids = [id,'b'.repeat(32)];
  const calls = api(t,(url,body)=>{
    if(url==='/auth/v1/user')return admin;
    assert.deepEqual(body,{action:'delete',payload:{image_ids:ids}});
    return {deleted:2};
  });
  const body = JSON.stringify({image_ids:ids});
  assert.equal((await products.DELETE(request('images','DELETE',body,{...cookie,origin:'https://example.net'}))).status,403);
  assert.equal((await products.DELETE(request('images','DELETE',body,cookie))).status,200);
  assert.equal(calls.mock.callCount(),2);
});
test('reorder publishes all seven slots as one request',async t=>{
  const slots = Array.from({length:7},(_,i)=>({key:'banner-'+(7-i)}));
  api(t,(url,body)=>{
    if(url==='/auth/v1/user')return admin;
    assert.deepEqual(body,{action:'banners',payload:slots});
    return slots;
  });
  const save = rows=>banners.PUT(request('banners','PUT',JSON.stringify(rows),cookie));
  assert.equal((await save(slots.slice(1))).status,400);
  assert.equal((await save(slots)).status,200);
});
