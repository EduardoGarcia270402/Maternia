export function validEcuadorId(value:unknown):value is string {
 if(typeof value!=='string'||!/^\d{10}$/.test(value))return false;
 const province=Number(value.slice(0,2));
 if(province<1||province>24||Number(value[2])>5)return false;
 let sum=0;
 for(let i=0;i<9;i++){let n=Number(value[i])*(i%2===0?2:1);if(n>9)n-=9;sum+=n}
 return (10-sum%10)%10===Number(value[9]);
}
export function validEmail(value:unknown):value is string {
 return typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value);
}
