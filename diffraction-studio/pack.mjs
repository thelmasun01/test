const enc=new TextEncoder();
export function npy(arr,shape,desc){
 const header0="{'descr': '"+desc+"', 'fortran_order': False, 'shape': ("+shape.join(', ')+(shape.length===1?',':'')+"), }";
 const header=enc.encode(header0+' '.repeat((64-(10+header0.length+1)%64)%64)+'\n'),out=new Uint8Array(10+header.length+arr.byteLength);
 out.set([147,78,85,77,80,89,1,0,header.length%256,header.length>>8]);out.set(header,10);out.set(new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),10+header.length);return out;
}
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
function checksum(b){let c=-1;for(let j=0;j<b.length;j++)c=(c>>>8)^crcTable[(c^b[j])&255];return (c^-1)>>>0}
export function zip(files){
 const blocks=[],dir=[];let offset=0;
 for(let [name,raw] of files){const data=typeof raw==='string'?enc.encode(raw):raw,n=enc.encode(name),crc=checksum(data);const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);h.set(n,30);
 const d=new Uint8Array(46+n.length),w=new DataView(d.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);d.set(n,46);blocks.push(h,data);dir.push(d);offset+=h.length+data.length;}
 const end=new Uint8Array(22),w=new DataView(end.buffer);w.setUint32(0,0x06054b50,true);w.setUint16(8,dir.length,true);w.setUint16(10,dir.length,true);w.setUint32(12,dir.reduce((s,x)=>s+x.length,0),true);w.setUint32(16,offset,true);return new Blob([...blocks,...dir,end],{type:'application/zip'})
}
export function save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000)}
const json=x=>JSON.stringify(x,null,2);
