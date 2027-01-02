// Disposable local EVM. Replace only the native verification response for policy tests.
const {box,deps} = require("./build.cjs");
const assert = require("node:assert/strict");
const {ethers:e} = require(deps+"/ethers");
const solc = require(deps+"/solc");
const provider = new e.providers.Web3Provider(require(deps+"/ganache").provider({chain:{chainId:196},logging:{quiet:true},wallet:{totalAccounts:4}}));
const z=e.constants.AddressZero, h=e.constants.HashZero;
async function run(){
    const sdk=await import(require("node:url").pathToFileURL(deps+"/xlayer-pqc/ml-dsa/index.js"));
    const [a,b,c]=await provider.listAccounts();
    const Alice=provider.getSigner(a), Bob=provider.getSigner(b);
    async function deploy(contract,...args){
        return (await new e.ContractFactory(contract.abi,contract.evm.bytecode.object,Alice).deploy(...args)).deployed();
    }
    const token=JSON.parse(solc.compile(JSON.stringify({language:"Solidity",sources:{"T.sol":{content:
        "pragma solidity ^0.8.24; contract T { address blocked; function blockPayee(address user) external {blocked=user;} mapping(address=>uint) public balanceOf; constructor(){balanceOf[msg.sender]=10000;} function transferFrom(address f,address t,uint n) public returns(bool){require(t!=blocked);balanceOf[f]-=n;balanceOf[t]+=n;return true;}function transfer(address t,uint n) public returns(bool){return transferFrom(msg.sender,t,n);}}" }},
        settings:{evmVersion:"shanghai",outputSelection:{"*":{"*":["abi","evm.bytecode.object"]}}}}))).contracts["T.sol"].T;
    const layers=require("./build.cjs");
    const scene=await deploy(layers.scene), backdrop=await deploy(layers.background);
    const art=await deploy(layers.art,scene.address,backdrop.address);
    if(process.argv.includes("--art")){
        const {chest}=await import("../../../app/defi/box/quantum/chest.ts");
        const now=(await provider.getBlock("latest")).timestamp;
        const hash=require("node:crypto").createHash("sha256");
        for(let s=0;s<4;s++)for(let i=0;i<9;i++)for(const p of [0,10,76,96,100])
            hash.update(chest(s,p,i,128,1900000000).replace(/<g clip-path="url\(#lens\)">.*?(?=<g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;34)/,""));
        assert.equal(hash.digest("hex"),"2ddd1e7f3c49df97ee30f20408afa75574e627bb0271ea2a2a4005e4c335ec27");
        console.log("180 closed previews unchanged outside the animated lens");
        for(const [i,count] of [0n,1n,1n<<64n,1n<<128n,3n+(2n<<64n)+(1n<<128n),2n].entries()){
            const raised=i!==5,style=i%4,packed=raised?count+(1n<<255n):count;
            const {svg}=unpack(await art.uri(999,1,0,now,false,false,packed,style,now-730*86400));
            const expected=chest(style,100,2,999,now,count,0,raised).replace(/[\r\n]/g,"");
            assert(svg===expected,"Artwork mismatch at sample "+i);
            assert(svg.includes(raised?"UNLOCKED":"READY TO OPEN"));
            console.log("Matched chain SVG",i,svg.length);
        }
        return;
    }

    const native="0x786C617965720000000000000000000000000100";
    const fixture=require("node:fs").readFileSync(__dirname+"/DeployProbe.sol","utf8").match(/hex"([a-f0-9]+)"/)[1];
    const vector=Buffer.from(fixture+"0".repeat(63)+"1","hex");
    assert(sdk.verifyInput(vector));
    const hash=e.utils.keccak256(vector);
    vector[5292]=2;
    assert(!sdk.verifyInput(vector));
    const probe=JSON.parse(solc.compile(JSON.stringify({language:"Solidity",sources:{"P.sol":{content:
        "pragma solidity ^0.8.24; contract P {fallback(bytes calldata data) external returns(bytes memory){return abi.encode(keccak256(data)=="+hash+");}}" }},
        settings:{evmVersion:"shanghai",outputSelection:{"*":{"*":["evm.deployedBytecode.object"]}}}}))).contracts["P.sol"].P;
    await assert.rejects(deploy(box,art.address,a,{gasLimit:28000000}));
    await provider.send("evm_setAccountCode",[native,"0x600160005260206000f3"]);
    await assert.rejects(deploy(box,art.address,a,{gasLimit:28000000}));
    await provider.send("evm_setAccountCode",[native,"0x"+probe.evm.deployedBytecode.object]);
    const q=await deploy(box,art.address,a,{gasLimit:28000000});
    const t=await deploy(token), u=await deploy(token);
    assert.equal(await q.name(),"BanmaoBoxQuantum");
    assert.equal(await q.symbol(),"BanmaoBoxQuantum");
    const gov=new e.Contract(await q.governance(),layers.gov.abi,Alice);
    const deadline=(await provider.getBlock("latest")).timestamp+3000;
    const keys=Array.from({length:6},()=>sdk.generate());
    function sign(i,d){
        const k=keys[i], msg=e.utils.arrayify(d);
        const proof=sdk.encodeVerifyInput(k.publicKey,sdk.sign(k.secretKey,msg),msg);
        assert(sdk.verifyInput(proof));
        return e.utils.hexlify(proof.slice(0,5261));
    }
    async function seal(i,release,independent,unlock=0,recipient=a){
        const terms=[recipient,unlock,release,independent,c,2500,i%4,0], assets=[[1,t.address,0,100],[1,u.address,0,200]];
        const sig=sign(i,await q.sealDigest(a,terms,assets,deadline));
        const receipt=await (await q.seal(terms,assets,deadline,sig,{value:(await q.quoteFee(unlock)).amount})).wait();
        const updates=receipt.events.filter(x=>x.event==="MetadataUpdate");
        assert.equal(updates.length,1);
        assert(updates[0].args[0].eq(await q.minted()));
    }
    await assert.rejects(seal(0,false,false));
    // Ganache has no native ML-DSA. A constant success stub cannot test signature rejection.
    await provider.send("evm_setAccountCode",[await q.ML_DSA(),"0x600160005260206000f3"]);
    if(process.argv.includes("--benchmark"))return require("./benchmark.cjs")({
        provider,q,a,c,z,h,sign,deadline,e,deploy,deps,sdk,scene,backdrop,art
    });
    await seal(0,false,false);
    const originalDigestState=await q.vault(1);
    const single=await (await q.connect(Bob).refreshMetadata(1)).wait();
    assert(single.events.some(x=>x.event==="MetadataUpdate"&&x.args[0].eq(1)));
    await assert.rejects(q.refreshMetadata(2));
    await assert.rejects(q.connect(Bob).refreshMetadataBatch(1,1));
    for(const range of [[0,1],[1,2],[2,1]])await assert.rejects(q.refreshMetadataBatch(...range));
    const batchSignal=await (await q.refreshMetadataBatch(1,1)).wait();
    assert(batchSignal.events.some(x=>x.event==="BatchMetadataUpdate"&&x.args[0].eq(1)&&x.args[1].eq(1)));
    assert.deepEqual(await q.vault(1),originalDigestState);
    const vault=async id=>new e.Contract(await q.vaultOf(id),layers.store.abi,Alice);
    const one=await vault(1);
    const key=(kind,token,id=0)=>e.utils.keccak256(e.utils.defaultAbiCoder.encode(["uint8","address","uint256"],[kind,token,id]));
    const kt=key(1,t.address); // ERC-20 position for custody checks
    if(process.argv.includes("--recovery"))return require("./RecoveryKit/check.cjs")({sdk,keys,seal,provider,a,q,t,deps,e});
    if(process.argv.includes("--dashboard")){
        const fs=require("node:fs"),path=require("node:path"),ts=require(deps+"/typescript"),viem=require(deps+"/viem");
        const {JSDOM}=require(path.resolve(process.argv[4],"jsdom"));
        const win=new JSDOM("").window;
        global.DOMParser=win.DOMParser;
        function load(file){
            const code=fs.readFileSync(path.join(__dirname,"../../../app/defi/box/quantum/",file),"utf8");
            const src=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
            const result={};
            new Function("require","exports",src+(file==="Governance.tsx"?"\nexports.read=read;exports.apis=[core,governance]":""))(name=>name==="wagmi"||name.endsWith(".css")?{}:name.startsWith("./")?load(name+".ts"):require(deps+"/"+name),result);
            return result;
        }
        const client=viem.createPublicClient({transport:viem.custom(provider.provider)});
        const {readChest}=load("snapshot.ts"),admin=load("Governance.tsx");
        const data=await readChest(client,q.address,1n,0n);
        assert(data.art?.svg.includes(">READY<") && data.art.svg.includes("NO TIME LOCK"));
        assert.equal(data.page.length,2);
        const dashboard=await admin.read(client,q.address);
        assert.equal(dashboard.admin,a);
        assert.equal(dashboard.gov,gov.address);
        for(const [i,api] of admin.apis.entries()){
            const iface=i===0?q.interface:gov.interface;
            for(const item of api)assert.equal(viem.toFunctionSelector(item),iface.getSighash(item.name));
        }
        const req=[0,1,z,h,deadline];
        await (await q.execute(req,sign(0,await q.requestDigest(req)),"0x")).wait();
        const refreshed=await readChest(client,q.address,1n,20n);
        assert.equal(refreshed.start,0n);
        assert(refreshed.art?.svg.includes(">EMPTY<")&&refreshed.blockNumber>data.blockNumber);
        win.close();
        console.log("Local collection and governance ABI match. Dashboard READY to EMPTY passed.");
        return;
    }
    if(process.argv.includes("--invariants"))return require("./invariants.cjs")({provider,q,a,c,e,z,h,sign,deadline,t,one,key,vault});
    if(!process.argv.includes("--skip-universal"))
        await require("./universal.cjs")({provider,q,one,a,b,c,e,z,h,sign,deadline,Alice,Bob,t,u,vault,key,deploy,deps});
    if(process.argv.includes("--universal-only"))return;
    {
        const snapshot=await provider.send("evm_snapshot",[]);
        const mock=JSON.parse(solc.compile(JSON.stringify({language:"Solidity",sources:{"M.sol":{content:`
            pragma solidity ^0.8.24;
            contract M {
                uint public mode;
                function set(uint n) external {mode=n;}
                fallback(bytes calldata) external returns(bytes memory) {
                    if(mode==1) revert();
                    if(mode==2) return hex"01";
                    if(mode==3) return abi.encode("bad");
                    if(mode==4) return new bytes(140000);
                    if(mode==5) mode=0;
                    return abi.encode("data:application/json;base64,eyJuYW1lIjoiVjIifQ==");
                }
            }`}},settings:{evmVersion:"shanghai",outputSelection:{"*":{"*":["abi","evm.bytecode.object"]}}}}))).contracts["M.sol"].M;
        const m=await deploy(mock), target=m.address;
        const tx=async p=>(await p).wait();
        async function advance(){
            await provider.send("evm_increaseTime",[172801]);
            await provider.send("evm_mine",[]);
        }
        const state=()=>Promise.all([q.vault(1),q.requestDigest([0,1,z,h,deadline]),
            ...[t,u].flatMap(asset=>[one.history(),asset.balanceOf(one.address)])]);
        const before=await state(), original=await q.tokenURI(1);
        assert.equal(await q.rendererAdmin(),a);
        assert.equal(await q.fallbackRenderer(),art.address);
        assert(await q.supportsInterface("0x49064906"));
        await assert.rejects(q.connect(Bob).scheduleRenderer(target));
        await assert.rejects(q.scheduleRenderer(b));
        await tx(q.scheduleRenderer(target));
        await assert.rejects(q.setRenderer(target));
        await assert.rejects(q.scheduleFreeze());
        await tx(q.cancelRendererChange());
        await tx(q.scheduleRenderer(target));
        await advance();
        await assert.rejects(q.connect(Bob).setRenderer(target));
        await tx(m.set(1));
        await assert.rejects(q.setRenderer(target));
        await tx(m.set(0));
        const receipt=await tx(q.setRenderer(target));
        assert(receipt.events.some(x=>x.event==="BatchMetadataUpdate"));
        assert.equal(await q.tokenURI(1),"data:application/json;base64,eyJuYW1lIjoiVjIifQ==");
        await tx(q.scheduleFreeze());
        await assert.rejects(q.freezeRenderer());
        await tx(q.setRenderer(art.address));
        assert.equal(await q.pendingRenderer(),z);
        assert.equal(await q.renderer(),art.address);
        await tx(q.scheduleRenderer(target));
        await advance();
        await tx(q.setRenderer(target));
        await tx(q.scheduleFreeze());
        await advance();
        await assert.rejects(q.connect(Bob).freezeRenderer());
        await tx(q.freezeRenderer());
        assert(await q.rendererFrozen());
        await assert.rejects(q.setRenderer(art.address));
        await assert.rejects(q.scheduleRenderer(t.address));
        for(const mode of [1,2,3,4,5]){
            await tx(m.set(mode));
            assert.equal(await q.tokenURI(1,{gasLimit:30000000}),original);
        }
        assert.deepEqual(await state(),before);
        assert(await provider.send("evm_revert",[snapshot]));
        console.log("Renderer controls, fallback and vault invariants passed");
        if(process.argv.includes("--renderer-only")) return;
    }
    {
        const snap=await provider.send("evm_snapshot",[]);
        const now=(await provider.getBlock("latest")).timestamp;
        const fees=["0.001","0.002","0.3","1","1.5","2","5","20","100"].map(x=>e.utils.parseEther(x));
        for(const [i,days] of [0,90,365,1095,1825,3650,9125,18250,36500].entries()){
            const stamp=now+days*86400;
            const quote=await q.quoteFee(stamp);
            assert(quote.level.eq(i+1) && quote.amount.eq(fees[i]));
            if(i) assert((await q.quoteFee(stamp-1)).amount.eq(fees[i-1]));
        }
        const terms=[a,now+400*86400,false,false,z,0,0,0], assets=[[1,t.address,0,100]];
        const digest=()=>q.sealDigest(a,terms,assets,deadline);
        const old=await digest(), sig=sign(4,old);
        for(const value of [0,fees[2].sub(1),fees[2].add(1)])
            await assert.rejects(q.seal(terms,assets,deadline,sig,{value}));
        await (await q.seal(terms,assets,deadline,sig,{value:fees[2]})).wait();
        assert((await q.accruedFees()).eq(fees[0].add(fees[2])));
        const before=await digest(), saved=await q.vault(2);
        await assert.rejects(gov.scheduleFeeUpdate([e.utils.parseEther("1"),...fees.slice(1)]));
        fees[2]=e.utils.parseEther("0.4");
        await assert.rejects(gov.connect(Bob).scheduleFeeUpdate(fees));
        await (await gov.scheduleFeeUpdate(fees)).wait();
        await assert.rejects(gov.executeFeeUpdate());
        await assert.rejects(gov.connect(Bob).cancelFeeUpdate());
        await (await gov.cancelFeeUpdate()).wait();
        await (await gov.scheduleFeeUpdate(fees)).wait();
        await provider.send("evm_increaseTime",[172801]);
        await provider.send("evm_mine",[]);
        await assert.rejects(gov.connect(Bob).executeFeeUpdate());
        await (await gov.executeFeeUpdate()).wait();
        assert((await q.quoteFee(now+400*86400)).amount.eq(fees[2]));
        assert.notEqual(await digest(),before);
        assert((await gov.feeSchedule()).current[2].eq(fees[2]));
        await assert.rejects(q.connect(Bob).withdrawFees(a));
        await (await q.withdrawFees(a)).wait();
        assert((await provider.getBalance(q.address)).isZero());
        assert((await q.accruedFees()).isZero());
        assert.deepEqual(await q.vault(2),saved);
        await (await q.scheduleFreeze()).wait();
        await (await gov.proposeAdmin(b)).wait();
        await assert.rejects(gov.connect(Bob).acceptAdmin());
        await provider.send("evm_increaseTime",[172801]);
        await provider.send("evm_mine",[]);
        await (await gov.connect(Bob).acceptAdmin()).wait();
        assert.equal(await q.rendererAdmin(),b);
        assert.equal(await q.pendingRenderer(),z);
        await assert.rejects(q.scheduleFreeze());
        await (await gov.connect(Bob).scheduleFeeFreeze()).wait();
        await provider.send("evm_increaseTime",[172801]);
        await provider.send("evm_mine",[]);
        await (await gov.connect(Bob).freezeFees()).wait();
        await assert.rejects(gov.connect(Bob).scheduleFeeUpdate(fees));
        assert((await t.balanceOf(one.address)).eq(100));
        assert((await t.balanceOf(await q.vaultOf(2))).eq(100));
        assert(await provider.send("evm_revert",[snap]));
        console.log("OKB fee tests passed");
    }
    {
        const snap=await provider.send("evm_snapshot",[]);
        const mine=async p=>(await p).wait();
        await seal(4,false,false,deadline,b);
        const qb=q.connect(Bob);
        assert.equal(await q.returnAddress(2),a);
        await assert.rejects(q.returnToSender(2,a,0));
        await assert.rejects(qb.returnToSender(2,c,0));
        await mine(qb.returnToSender(2,a,0));
        assert.equal(await q.ownerOf(2),a);
        assert.equal(await q.returnAddress(2),z);
        await assert.rejects(q.returnToSender(2,b,1));
        await seal(5,false,true,0,b);
        await assert.rejects(qb.transferFrom(b,b,3));
        await mine(qb.keepPermanently(3,0));
        await assert.rejects(qb.returnToSender(3,a,1));
        await mine(qb.transferFrom(b,a,3));
        assert.equal(await q.returnAddress(3),b);
        await assert.rejects(q.returnToSender(3,b,0));
        const wallet=e.Wallet.createRandom();
        const req=[4,1,wallet.address,e.utils.keccak256(keys[1].publicKey),deadline+7*86400];
        const pre=sign(0,await q.requestDigest(req));
        const accept=sign(1,await q.acceptanceDigest(req));
        const consent=await wallet.signMessage(await q.handoverMessage(req));
        const bundle=e.utils.hexConcat([accept,consent]);
        await assert.rejects(q.execute(req,pre,accept));
        await assert.rejects(q.execute([...req.slice(0,4),deadline+31*86400],pre,bundle));
        await assert.rejects(q.execute([4,1,b,req[3],req[4]],pre,bundle));
        await assert.rejects(q.execute(req,pre,e.utils.hexConcat([pre,consent])));
        await assert.rejects(q.execute(req,accept,bundle));
        await assert.rejects(qb.execute(req,pre,bundle));
        assert.equal(await q.ownerOf(1),a);
        await mine(q.execute(req,pre,bundle));
        const [owner,state]=await q.vault(1);
        assert.equal(owner,wallet.address);
        assert.equal(state.key,req[3]);
        assert(state.generation.eq(2)&&state.nonce.eq(1));
        assert.equal(await q.returnAddress(1),z);
        assert(await provider.send("evm_revert",[snap]));
        console.log("Deployment probe, return, commitment and handover passed");
    }
    const meta=JSON.parse(Buffer.from((await q.tokenURI(1)).split(",")[1],"base64").toString());
    assert.equal(meta.name,"BanmaoBoxQuantum #1");
    assert.equal(meta.attributes.find(t=>t.trait_type==="Key generation").value,1);
    assert.match(unpack(await q.tokenURI(1)).svg,/NO TIME LOCK/);
    await assert.rejects(q.transferFrom(a,b,1));
    const req=[0,1,z,h,deadline], old=sign(0,await q.requestDigest(req));
    await assert.rejects(q.connect(Bob).execute(req,old,"0x"));
    const forge=[2,1,z,e.utils.keccak256(keys[1].publicKey),deadline];
    await (await q.execute(forge,sign(0,await q.requestDigest(forge)),sign(1,await q.acceptanceDigest(forge)))).wait();
    await assert.rejects(q.execute(req,old,"0x"));
    const move=[3,1,b,h,deadline];
    await (await q.execute(move,sign(1,await q.requestDigest(move)),"0x")).wait();
    await (await t.blockPayee(c)).wait();
    {
        const early=[7,1,z,h,deadline];
        await assert.rejects(q.connect(Bob).execute(early,sign(1,await q.requestDigest(early)),"0x"));
    }
    const picks=e.utils.defaultAbiCoder.encode(["bytes32[]"],[[kt]]);
    const partial=[1,1,z,e.utils.keccak256(picks),deadline];
    await (await q.connect(Bob).execute(partial,sign(1,await q.requestDigest(partial)),picks)).wait();
    assert.match(unpack(await q.tokenURI(1)).svg,/>OPEN</);
    {
        const snap=await provider.send("evm_snapshot",[]);
        const burn=[7,1,z,h,deadline];
        await (await u.blockPayee(b)).wait();
        await assert.rejects(q.connect(Bob).execute(burn,sign(1,await q.requestDigest(burn)),"0x"));
        assert.equal(await q.ownerOf(1),b);
        assert((await one.size()).eq(1));
        const redirect=[0,1,a,h,deadline];
        await (await q.connect(Bob).execute(redirect,sign(1,await q.requestDigest(redirect)),"0x")).wait();
        assert((await one.size()).eq(0));
        assert(await provider.send("evm_revert",[snap]));
    }
    {
        const snap=await provider.send("evm_snapshot",[]);
        const burn=[7,1,a,h,deadline];
        const prior=await u.balanceOf(a);
        await assert.rejects(q.execute(burn,sign(1,await q.requestDigest(burn)),"0x"));
        await (await q.connect(Bob).execute(burn,sign(1,await q.requestDigest(burn)),"0x")).wait();
        await assert.rejects(q.ownerOf(1));
        assert((await u.balanceOf(a)).eq(prior.add(150)));
        assert((await one.size()).eq(0));
        assert((await one.claims(kt)).amount.eq(25));
        assert(await provider.send("evm_revert",[snap]));
    }
    assert.equal(String(await t.balanceOf(b)),"75");
    assert.equal(String(await t.balanceOf(c)),"0");
    assert.equal(await q.returnAddress(1),z);
    assert((await one.claims(kt)).amount.eq(25));
    assert((await t.balanceOf(one.address)).eq(25));
    const partner=one.connect(provider.getSigner(c));
    await assert.rejects(partner.claimPartner(kt,c));
    await assert.rejects(one.claimPartner(kt,c));
    await (await t.blockPayee(z)).wait();
    await (await partner.claimPartner(kt,c)).wait();
    assert.equal(String(await t.balanceOf(c)),"25");
    assert((await t.balanceOf(one.address)).isZero());
    await assert.rejects(partner.claimPartner(kt,c));
    assert.equal((await one.page(0)).length,1);
    await (await q.connect(Bob).execute(req,sign(1,await q.requestDigest(req)),"0x")).wait();
    assert.equal(await q.ownerOf(1),b);
    const empty=unpack(await q.tokenURI(1));
    assert.match(empty.svg,/EMPTY/);
    const retire=[7,1,z,h,deadline];
    const signedRetire=sign(1,await q.requestDigest(retire));
    await assert.rejects(q.execute(retire,signedRetire,"0x"));
    await (await q.connect(Bob).execute(retire,signedRetire,"0x")).wait();
    await assert.rejects(q.ownerOf(1));
    await assert.rejects(seal(2,true,true));
    await seal(2,true,false);
    const redirected=[0,2,b,h,deadline];
    await assert.rejects(q.connect(Bob).execute(redirected,sign(2,await q.requestDigest(redirected)),"0x"));
    const gift=[0,2,z,h,deadline], d=await q.requestDigest(gift);
    await assert.rejects(q.transferFrom(a,b,2));
    const protectedMove=[3,2,b,h,deadline];
    await (await q.execute(protectedMove,sign(2,await q.requestDigest(protectedMove)),"0x")).wait();
    assert.notEqual(await q.requestDigest(gift),d);
    await (await q.execute(gift,sign(2,await q.requestDigest(gift)),"0x")).wait();
    assert.equal(String(await t.balanceOf(b)),"150");
    await seal(3,true,false,deadline);
    const locked=[0,3,z,h,deadline];
    await assert.rejects(q.execute(locked,sign(3,await q.requestDigest(locked)),"0x"));
    await assert.rejects(seal(3,false,true));
    const {chest,tiers,tierDays}=await import("../../../app/defi/box/quantum/chest.ts");
    const renderer=new e.Contract(await q.renderer(),require("./build.cjs").art.abi,Alice);
    assert.equal(await renderer.background(),backdrop.address);
    const layer=await renderer.scene();
    assert.notEqual(layer,renderer.address);
    assert.notEqual(await provider.getCode(layer),"0x");
    function unpack(uri){
        const meta=JSON.parse(Buffer.from(uri.split(",")[1],"base64").toString());
        const svg=Buffer.from(meta.image.split(",")[1],"base64").toString();
        assert.doesNotMatch(svg,/<image|<script|<foreignObject|href="(?!#)/i);
        assert.equal(svg.match(/<svg\b/g)?.length,1);
        assert.equal(svg.match(/<\/svg>/g)?.length,1);
        const ids=[...svg.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
        const defined=new Set(ids);
        assert.equal(ids.length,defined.size,"duplicate SVG id");
        for(const [,ref] of svg.matchAll(/(?:href="#|url\(#)([\w-]+)/g)) {
            assert(defined.has(ref),"unresolved SVG reference "+ref);
        }
        return {meta,svg};
    }
    const now=(await provider.getBlock("latest")).timestamp;
    for(let style=0;style<4;style++){
        for(const progress of [0,5,75,95,100]){
            const created=now-progress*1000, unlock=created+100000;
            const {meta,svg}=unpack(await renderer.uri(7,1,0,unlock,false,false,2,style,created));
            assert.equal(meta.attributes[0].value,["Personal","Gift","Shared","Legacy"][style]);
            assert.equal(meta.attributes[1].value,progress<100?"Locked":"Ready");
            assert.equal(meta.attributes[4].value,progress);
            const expected=chest(style,progress,0,7,unlock,2,unlock-now).replace(/[\r\n]/g,"");
            if(svg!==expected){
                const i=[...expected].findIndex((c,i)=>svg[i]!==c);
                throw Error("SVG mismatch "+style+" / "+progress+" at "+i+": "+svg.slice(i,i+75)+" vs "+expected.slice(i,i+75));
            }
        }
    }
    for(const [i,days] of tierDays.entries()){
        const unlock=now+days*86400;
        const {meta,svg}=unpack(await renderer.uri(123,1,0,unlock,false,false,2,3,now));
        assert.equal(meta.attributes[2].value,tiers[i]);
        assert.equal(svg===chest(3,i===0?100:0,i,123,unlock,2,unlock-now).replace(/[\r\n]/g,""),true);
    }
    const leap=Date.UTC(2032,1,29,8,30)/1000;
    assert.match(unpack(await renderer.uri(3,1,0,leap,false,false,2,0,now)).svg,/2032-02-29 08:30/);
    assert.match(unpack(await q.tokenURI(3)).svg,/SEALED/);
    await provider.send("evm_increaseTime",[900]);
    await provider.send("evm_mine",[]);
    assert.match(unpack(await q.tokenURI(3)).svg,/SLEEPING/);
    await provider.send("evm_increaseTime",[2200]);
    await provider.send("evm_mine",[]);
    assert.match(unpack(await q.tokenURI(3)).svg,/READY/);
    console.log("Quantum policy and SDK checks passed");
}
run().catch(err=>{console.error(err);process.exitCode=1});
