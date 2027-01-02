// Read-only network checks. Uses the public constructor fixture, never a wallet.
const fs=require("node:fs"),assert=require("node:assert/strict");
const vector=fs.readFileSync(__dirname+"/DeployProbe.sol","utf8").match(/hex"([a-f0-9]+)"/)[1];
const verifier="0x786c617965720000000000000000000000000100";
async function check(endpoint){
    async function read(method,params=[]){
        const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(14000)});
        if(!response.ok) throw Error("HTTP "+response.status);
        const {result,error}=await response.json();
        if(error) throw Error(method+" failed: "+error.code);
        return result;
    }
    const chain=Number(await read("eth_chainId"));
    assert.equal(chain,196);
    const block=await read("eth_getBlockByNumber",["latest",false]);
    console.log(endpoint,chain,Number(block.number),new Date(Number(block.timestamp)*1000).toISOString(),"block gas",Number(block.gasLimit),"suggested wei/gas",Number(await read("eth_gasPrice")));
    for(const n of [1,2]){
        const data="0x"+vector+n.toString(16).padStart(64,"0");
        const out=await read("eth_call",[{to:verifier,data},block.number]);
        assert.equal(out,"0x"+(2-n).toString(16).padStart(64,"0"));
    }
    console.log("Valid and invalid constructor vectors returned expected words.");
}
(async()=>{
    for(const endpoint of ["https://rpc.xlayer.tech","https://xlayerrpc.okx.com"]){
        try{await check(endpoint);return}
        catch(err){console.error(endpoint,err.cause?.code||err.message)}
    }
    process.exitCode=1;
})();
