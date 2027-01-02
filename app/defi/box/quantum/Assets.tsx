"use client";

import {useState} from "react";
import {encodeAbiParameters,formatEther,getAddress,keccak256,parseEther,zeroAddress,type Address,type Hex} from "viem";
import {erc20Abi,erc721Abi,erc1155Abi,isAddress,formatUnits} from "viem";
import {useBalance,useReadContract} from "wagmi";
import {abi} from "./abi";
import {vaultAbi} from "./vaultAbi";
import s from "./quantum.module.css";

type Text=(en:string,vn:string)=>string;
export const standards=["OKB","ERC-20","ERC-721","ERC-1155"];
export const emptyRow={kind:1,token:"",tokenId:"",amount:""};
type Row=typeof emptyRow;
export type Asset={kind:number;token:Address;tokenId:bigint;amount:bigint};
export function position(a:Pick<Asset,"kind"|"token"|"tokenId">){
  return keccak256(encodeAbiParameters([{type:"uint8"},{type:"address"},{type:"uint256"}],[a.kind,a.token,a.tokenId]));
}
function raw(text:string){
  if(!/^\d+$/.test(text))throw Error();
  return BigInt(text);
}
export function parseRow(row:Row):Asset {
  const {kind,amount}=row;
  if(kind===0&&!/^\d+(\.\d{1,18})?$/.test(amount))throw Error();
  const n=kind===0?parseEther(amount):kind===2?1n:raw(amount);
  if(n<=0n||n>=1n<<256n||(kind!==0&&getAddress(row.token)===zeroAddress)||(kind>=2&&raw(row.tokenId)>=1n<<256n)) throw Error();
  return {kind,token:kind===0?zeroAddress:getAddress(row.token),tokenId:kind>=2?raw(row.tokenId):0n,amount:n};
}
export function batch(rows:Row[]){
  const assets=rows.map(parseRow);
  if(new Set(assets.map(position)).size!==assets.length)throw Error();
  return {assets,principal:assets.find(x=>x.kind===0)?.amount??0n};
}
export function label(a:Asset){
  if(a.kind===0)return formatEther(a.amount)+" OKB";
  return standards[a.kind]+" · "+a.token+(a.kind>=2?" #"+a.tokenId:"")+(a.kind===2?"":" × "+a.amount);
}
export function Fields({row,set,t,lookup=false,noAmount=false}:{row:Row;set:(r:Row)=>void;t:Text;lookup?:boolean;noAmount?:boolean}){
  return <div className={s.policy}>
    <label>{t("Standard","Loại tài sản")}<select value={row.kind} onChange={e=>set({...emptyRow,kind:Number(e.target.value)})}>
      {standards.map((x,i)=>lookup&&i===2?null:<option value={i} key={i}>{x}</option>)}
    </select></label>
    {row.kind!==0&&<label>{t("Token contract","Hợp đồng token")}<input value={row.token} placeholder="0x…" onChange={e=>set({...row,token:e.target.value.trim()})}/></label>}
    {row.kind>=2&&<label>Token ID<input inputMode="numeric" value={row.tokenId} onChange={e=>set({...row,tokenId:e.target.value})}/></label>}
    {!lookup&&!noAmount&&row.kind!==2&&<label>{row.kind===0?"OKB":t("Raw units","Đơn vị gốc")}<input placeholder={row.kind===0?"0.00":"0"} inputMode={row.kind===0?"decimal":"numeric"} value={row.amount} onChange={e=>set({...row,amount:e.target.value})}/></label>}
  </div>;
}
function WalletAsset({row,account,chain,spender,t,fill}:{row:Row;account:Address;chain:number;spender?:Address;t:Text;fill:(n:string)=>void}){
  const token=isAddress(row.token)?row.token:undefined;
  const id=/^\d{1,78}$/.test(row.tokenId)&&BigInt(row.tokenId)<1n<<256n?BigInt(row.tokenId):undefined;
  const opts={chainId:chain,address:token};
  const okb=useBalance({chainId:chain,address:account,query:{enabled:!row.kind}});
  const erc=useReadContract({...opts,abi:erc20Abi,functionName:"balanceOf",args:[account],query:{enabled:row.kind===1&&!!token}});
  const units=useReadContract({...opts,abi:erc20Abi,functionName:"decimals",query:{enabled:row.kind===1&&!!token}});
  const symbol=useReadContract({...opts,abi:erc20Abi,functionName:"symbol",query:{enabled:row.kind===1&&!!token}});
  const nft=useReadContract({...opts,abi:erc721Abi,functionName:"ownerOf",args:[id??0n],query:{enabled:row.kind===2&&!!token&&id!==undefined}});
  const multi=useReadContract({...opts,abi:erc1155Abi,functionName:"balanceOf",args:[account,id??0n],query:{enabled:row.kind===3&&!!token&&id!==undefined}});
  const query={enabled:!!spender&&!!token,refetchInterval:12000};
  const allowance=useReadContract({...opts,abi:erc20Abi,functionName:"allowance",args:[account,spender??zeroAddress],query:{...query,enabled:query.enabled&&row.kind===1}});
  const approved=useReadContract({...opts,abi:erc721Abi,functionName:"getApproved",args:[id??0n],query:{...query,enabled:query.enabled&&row.kind===2&&id!==undefined}});
  const all=useReadContract({...opts,abi:erc721Abi,functionName:"isApprovedForAll",args:[account,spender??zeroAddress],query:{...query,enabled:query.enabled&&row.kind>=2}});
  const balance=row.kind===0?okb.data?.value:row.kind===1?erc.data:row.kind===3?multi.data:undefined;
  const enough=row.kind===1?allowance.data!==undefined&&/^\d+$/.test(row.amount)&&BigInt(row.amount)>0n&&allowance.data>=BigInt(row.amount):all.data||row.kind===2&&!!spender&&approved.data?.toLowerCase()===spender.toLowerCase();
  const decimals=row.kind===0?18:row.kind===1?units.data:0;
  return <div className={s.choices}>
    {balance!==undefined&&<span>{t("Balance","Số dư")} · {decimals!==undefined?formatUnits(balance,decimals):balance.toString()+" raw"} {row.kind===0?"OKB":row.kind===1?symbol.data?.slice(0,18):""}</span>}
    {row.kind===2&&nft.data&&<span>{nft.data.toLowerCase()===account.toLowerCase()?t("In your wallet","NFT có trong ví"):t("Different owner","NFT thuộc ví khác")}</span>}
    {!!row.kind&&balance!==undefined&&balance>0n&&<button onClick={()=>fill(String(balance))}>MAX</button>}
    {row.kind===1&&decimals!==undefined&&/^\d+$/.test(row.amount)&&<strong>→ {formatUnits(BigInt(row.amount),decimals)} {symbol.data?.slice(0,18)}</strong>}
    {!!row.kind&&!!token&&<small>{enough?t("Approved","Đã cấp quyền"):t("Check approval","Kiểm tra quyền chi")}</small>}
  </div>
}
export function DepositRows({chain,account,t,rows,set,spender,enabled,approve,fee}:{chain?:number;account?:Address;t:Text;rows:Row[];set:(v:Row[])=>void;spender?:Address;enabled:boolean;approve:(i:number,revoke:boolean)=>void;fee?:bigint}){
  let principal:bigint|undefined;
  try{principal=batch(rows).principal}catch{}
  return <>
    <div className={s.command}><h3>{t("Assets to deposit","Tài sản sẽ nạp")}</h3><span className={s.kicker}>{rows.length} / 20</span></div>
    <p>{t("Use raw units for tokens. Enter OKB in whole or decimal OKB. Combine duplicate positions. Never transfer directly to a vault.","Token dùng đơn vị gốc. OKB nhập theo số OKB, có thể dùng số thập phân. Gộp các mục trùng. Không chuyển trực tiếp vào vault.")}</p>
    {spender&&<p className={s.notice}>{t("Approval address for tokens and NFTs only","Địa chỉ cấp quyền cho token và NFT, OKB không cần cấp quyền")} · {spender}</p>}
    {rows.map((row,i)=><div key={i} className={s.position}>
      <small>#{i+1} · {standards[row.kind]}</small>
      <Fields row={row} set={r=>set(rows.map((x,j)=>i===j?r:x))} t={t}/>
      {chain&&account&&<WalletAsset {...{chain,account,spender,row,t}} fill={amount=>set(rows.map((x,j)=>i===j?{...x,amount}:x))}/>}

      {row.kind===3&&<p>{t("ERC-1155 approval covers this entire collection. Revoke after depositing.","Quyền ERC-1155 áp dụng cho cả bộ sưu tập. Hãy thu hồi sau khi nạp.")}</p>}
      <div className={s.choices}>
        {row.kind!==0&&<button disabled={!enabled||!spender} onClick={()=>approve(i,false)}>{row.kind===3?t("Approve collection","Cho phép cả bộ"):row.kind===2?t("Approve NFT","Cho phép NFT"):t("Approve exact amount","Cấp quyền đúng lượng")}</button>}
        {row.kind!==0&&<button disabled={!spender} onClick={()=>approve(i,true)}>{t("Revoke","Thu hồi")}</button>}
        {rows.length>1&&<button onClick={()=>set(rows.filter((_,j)=>i!==j))}>{t("Remove","Bỏ")}</button>}
      </div>
    </div>)}
    <div className={s.choices}>{standards.map((name,kind)=><button key={kind} disabled={rows.length>=20} onClick={()=>set([...rows,{...emptyRow,kind}])}>+ {name}</button>)}</div>
    {principal===undefined&&<p>{t("Complete each entry with a valid address, ID and amount. Combine duplicates.","Điền đủ địa chỉ, ID và số lượng hợp lệ. Gộp các mục trùng.")}</p>}
    {principal!==undefined&&fee!==undefined&&<dl className={s.bill}>
      <div><dt>{t("Into the vault","OKB vào rương")}</dt><dd>{formatEther(principal)} OKB</dd></div>
      <div><dt>{t("Creation fee","Phí tạo rương")}</dt><dd>{formatEther(fee)} OKB</dd></div>
      <div><dt>{t("Total OKB before gas","Tổng OKB chưa gồm gas")}</dt><dd>{formatEther(principal+fee)} OKB</dd></div>
    </dl>}
  </>;
}

export function Partner({collection,chain,address,t,send}:{collection?:Address;chain:number;address?:Address;t:Text;send:(vault:Address,key:Hex,to:Address)=>Promise<void>}){
  const [destination,setDestination]=useState("");
  let to:Address|undefined;
  try{to=destination?getAddress(destination):address}catch{}
  const [id,setId]=useState("");
  const [row,setRow]=useState(emptyRow);
  const valid=/^[1-9]\d{0,76}$/.test(id);
  const {data:store}=useReadContract({address:collection,abi,chainId:chain,functionName:"vaultOf",args:[valid?BigInt(id):0n],query:{enabled:!!collection&&valid}});
  let key:Hex|undefined;
  try{key=position(parseRow({...row,amount:"1"}))}catch{}
  const active=!!collection&&valid&&!!store&&store!==zeroAddress;
  const claim=useReadContract({address:store,abi:vaultAbi,chainId:chain,functionName:"claims",args:[key??("0x"+"0".repeat(64)) as Hex],query:{enabled:active&&!!key}});
  const partner=useReadContract({address:store,abi:vaultAbi,chainId:chain,functionName:"partner",query:{enabled:active}});
  return <>
    <h2>{t("Partner payouts","Nhận phần đối tác")}</h2>
    <p>{t("Each vault holds its own claims, even after the NFT is burned. ERC-721 goes entirely to the owner.","Mỗi vault giữ phần đối tác riêng, kể cả khi NFT rương đã đốt. ERC-721 thuộc trọn về chủ rương.")}</p>
    <label>{t("Chest ID","ID rương")}<input value={id} onChange={e=>setId(e.target.value)}/></label>
    <Fields t={t} row={row} set={setRow} lookup/>
    {active&&store&&<p>{store} · Partner {partner.data}</p>}
    {active&&key&&claim.data&&<p>{row.kind===0?formatEther(claim.data[3])+" OKB":String(claim.data[3])+t(" raw units"," đơn vị gốc")}</p>}
    <label>{t("Receive at · blank for your wallet","Ví nhận · để trống để dùng ví kết nối")}<input value={destination} placeholder={address} onChange={e=>setDestination(e.target.value.trim())}/></label>
    <button disabled={!to||to===zeroAddress||to===store||!active||!key||!address||partner.data?.toLowerCase()!==address.toLowerCase()||!claim.data?.[3]} onClick={async()=>{if(store&&key&&to){await send(store,key,to);await claim.refetch()}}}>{t("Claim payout","Nhận phần chia")}</button>
  </>;
}
