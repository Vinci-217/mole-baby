import {getItem} from '../catalog';
import type {GameReceipt} from './game-receipt';
import './GameRewardItem.css';

/** The result view renders the granted item, never guesses from the score. */
export default function GameRewardItem({receipt}:{receipt:GameReceipt|null}){
 const item=getItem(receipt?.itemId);
 const prize=receipt?.prize;
 const image=prize?.image??item?.image;
 return <>{image&&<img className="game-reward-icon" src={image} alt="" width={28} height={30} draggable={false}/>}<strong>{prize?prize.kind==='item'?'+1':'已解锁':`+${receipt?.food??0}`}</strong><span>{prize?.name??item?.name??'随机奖励'}</span></>;
}
