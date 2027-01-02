const fs=require("fs"),path=require("path"),os=require("os"),crypto=require("crypto");
const deps=path.resolve(process.argv[2]),webpack=require(deps+"/webpack"),ts=require(deps+"/typescript");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"bmq-kit-")),ui=path.resolve(__dirname,"../../../../app/defi/box/quantum");
const read=f=>fs.readFileSync(f,"utf8"),write=(f,v)=>fs.writeFileSync(path.join(__dirname,f),v);
for(const name of ["key","packet","abi","vaultAbi"]){
 const src=read(path.join(ui,name+".ts"));
 fs.writeFileSync(path.join(dir,name+".js"),ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);
 if(name==="abi"||name==="vaultAbi")write(name==="abi"?"ContractABI.json":"VaultABI.json",JSON.stringify(JSON.parse(src.split(" = ")[1].split(" as const")[0]),null,2));
}
fs.copyFileSync(path.join(__dirname,"kit.js"),path.join(dir,"kit.js"));
const off='<label>Bản sao lưu .bmq<input type="file" id="key" accept=".bmq"></label><label>Mật khẩu tệp<input type="password" id="password" autocomplete="off"></label><button id="inspect">Kiểm tra bản sao lưu</button><p>Mật khẩu được xóa sau mỗi lần dùng. Không nhập seed ví. Hãy ngắt mạng và dùng thiết bị tin cậy.</p>';
const online='<label>Địa chỉ collection đã xác minh<input id="address" placeholder="0x…"></label><label>ID rương<input id="id" inputmode="numeric"></label><label>Vị trí đầu tiên (từ 0)<input id="start" type="number" min="0" value="0"></label><label>Số mục tối đa (1–20)<input type="number" id="limit" min="1" max="20" value="20"></label><button id="prepare">Đọc rương và xuất yêu cầu</button><p>Chỉ ví chủ NFT • X Layer 196 / 1952. Giữ nguyên thông số khi nạp chữ ký. Không nhập khóa trên máy này.</p>';
async function run(){
 for(const offline of [true,false]){
 const name=offline?"OfflineSigner":"WalletBridge";
 const code=await new Promise((resolve,reject)=>webpack({mode:"production",devtool:false,context:dir,entry:"./kit.js",resolve:{modules:["node_modules",deps]},output:{path:dir,filename:name+".js",publicPath:""},plugins:[new webpack.DefinePlugin({OFFLINE:JSON.stringify(offline)}),new webpack.optimize.LimitChunkCountPlugin({maxChunks:1})]},(err,stats)=>{
 if(err||stats.hasErrors())return reject(err||Error(stats.toString({all:false,errors:true})));
 resolve(read(path.join(dir,name+".js")).replace(/<\/script/gi,"<\\/script"));
 }));
 const hash=crypto.createHash("sha256").update(code).digest("base64");
 const title=offline?"Ký ngoại tuyến":"Kết nối ví";
 write(name+".html",`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>BanmaoBoxQuantum · ${title}</title><style>body{margin:4vh auto;padding:18px;max-width:670px;background:#101827;color:#ebeef6;font:16px/1.55 system-ui}header{color:#ffcb70;font-weight:700}section{background:#1d293d;padding:22px;border:1px solid #344761;border-radius:18px;margin:16px 0}input:not([type=checkbox]),button{display:block;padding:12px;width:100%;box-sizing:border-box;border:1px solid #58708d;border-radius:10px;background:#101827;color:white;margin:6px 0 16px;font:inherit}button{background:#ffcf73;color:#212331;font-weight:bold;cursor:pointer}button:disabled{opacity:.5}pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#8de6d6}p{color:#c8d2e2}</style><header>BanmaoBoxQuantum　/　Recovery Kit　·　v4</header><h1>${title}</h1><section>${offline?off:online}</section><section><label>${offline?"Yêu cầu request":"Chữ ký signed"} (.bmqreq / .bmqsig / .json)<input id="input" type="file" accept=".json,.bmqreq,.bmqsig"></label><button id="review">Kiểm tra nội dung</button><pre id="details"></pre><label><input type="checkbox" id="approve"> Tôi đã kiểm tra mạng, collection, chủ NFT, partner và từng tài sản.</label><button id="${offline?"sign":"send"}">${offline?"Ký và lưu chữ ký":"Kiểm tra lại và mở ví xác nhận"}</button><pre role="status" id="status"></pre></section><script>${code}</script></html>`);
 const license=path.join(dir,name+".js.LICENSE.txt");if(fs.existsSync(license))write(name+".js.LICENSE.txt",read(license));
 console.log(name,code.length);
 }
 write("SHA256SUMS.txt",["OfflineSigner.html","WalletBridge.html","ContractABI.json","VaultABI.json"].map(f=>crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname,f))).digest("hex")+"  "+f).join("\n")+"\n");
}
run().catch(e=>{console.error(e);process.exitCode=1});
