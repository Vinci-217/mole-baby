import { useState } from 'react';
import type { CSSProperties } from 'react';
import { buyItems, getItem, getStage, MAX_INVENTORY } from '../game';
import type { GameState, ItemCategory, PetItem } from '../game';
import { SHOP_ITEMS } from '../catalog';
import { itemEffectLine } from './CarePocket';
import './ShopBook.css';

const BOOK_PAGE_SIZE = 9;
const books: { id: ItemCategory; title: string; short: string; color: string; icon: string }[] = [
  { id: 'food', title: '美味食谱', short: '食物', color: '#e8942b', icon: '180017' },
  { id: 'drink', title: '咕嘟饮品', short: '饮品', color: '#67b3c4', icon: '180002' },
  { id: 'clean', title: '香香手册', short: '清洁', color: '#93b454', icon: '180003' },
  { id: 'medicine', title: '健康宝典', short: '药水', color: '#cf88a5', icon: '180005' },
  { id: 'toy', title: '玩具', short: '玩具', color: '#a591c3', icon: '180004' },
];

export interface ShopBookProps {
  pet: GameState;
  onBuy: (quantities: Readonly<Record<string, number>>) => boolean;
  initialCategory?: ItemCategory;
}

export default function ShopBook({pet, onBuy, initialCategory = 'food'}: ShopBookProps) {
  const [category, setCategory] = useState<ItemCategory>(
    books.some(book => book.id === initialCategory) ? initialCategory : 'food',
  );
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [batch, setBatch] = useState(false);
  const [order, setOrder] = useState<{ quantities: Record<string, number>; message: string }>({quantities:{},message:''});
  const book = books.find(value => value.id === category)!;
  const items = SHOP_ITEMS.filter(item => item.category === category);
  const pages = Math.max(1, Math.ceil(items.length / BOOK_PAGE_SIZE));
  const visible = items.slice(page * BOOK_PAGE_SIZE, (page + 1) * BOOK_PAGE_SIZE);
  const selected = visible.find(item => item.id === selectedId) ?? visible[0];
  const count = selected ? pet.inventory[selected.id] ?? 0 : 0;
  const full = count >= (selected?.reusable ? 1 : MAX_INVENTORY);
  const enough = selected && pet.coins >= selected.price;
  const locked = selected && getStage(pet.growth) < selected.minStage;
  const orderLines = Object.entries(order.quantities).map(([id, quantity]) => ({ item: getItem(id)!, quantity }));
  const orderCount = orderLines.reduce((sum, line) => sum + line.quantity, 0);
  const orderCost = orderLines.reduce((sum, {item, quantity}) => sum + item.price * quantity, 0);

  function changeBook(next: ItemCategory) { setCategory(next); setPage(0); setSelectedId(null); }
  function turnPage(next: number) { setPage(Math.max(0, Math.min(pages - 1, next))); setSelectedId(null); }
  function selectItem(item: PetItem) {
    setSelectedId(item.id);
    if (!batch) return;
    setOrder(current => {
      const quantities = {...current.quantities, [item.id]: (current.quantities[item.id] ?? 0) + 1};
      const result = buyItems(pet, quantities);
      return result.ok ? {quantities,message:''} : {...current,message:result.message};
    });
  }
  function removeOne(id: string) {
    setOrder(current => {
      const quantities = {...current.quantities};
      if (quantities[id] === 1) delete quantities[id];
      else quantities[id] -= 1;
      return {quantities,message:''};
    });
  }

  return <section className="shop-book" aria-label="拉姆用品商店" style={{ '--book-color': book.color } as CSSProperties}>
    <header className="bookshop-heading">
      <div><img src="./assets/original/ui/icon-book-large.png" alt="" draggable={false}/><h3>拉姆用品商店</h3></div>
      <span>{pet.coins} 摩尔豆</span>
    </header>
    <nav className="bookshop-shelf" aria-label="商店图书分类">{books.map(value => <button type="button" key={value.id} className="bookshop-cover" style={{ '--cover-color': value.color } as CSSProperties} aria-label={`翻开${value.short}商品书`} aria-pressed={category === value.id} onClick={() => changeBook(value.id)}><span className="bookshop-cover-spine" aria-hidden="true"/><img src={`./assets/original/items/${value.icon}.png`} alt="" draggable={false}/><span>{value.title}</span></button>)}</nav>
    <section className="bookshop-batch" aria-label="批量选购">
      <div className="bookshop-batch-actions">
        <button type="button" aria-pressed={batch} onClick={() => {
          setBatch(!batch);
          setOrder({quantities:{},message:''});
        }}>批量购买</button>
        {batch && <>
          <span>{orderCount ? `已选 ${orderCount} 份 · ${orderCost} 摩尔豆` : '点一下，就能挑一份哦！'}</span>
          <button type="button" className="bookshop-checkout" disabled={!orderCount || orderCost > pet.coins} onClick={() => {
            if (onBuy(order.quantities)) setOrder({quantities:{},message:`买好啦，${orderCount} 份用品都收进背包喽！`});
          }}>确认购买</button>
        </>}
      </div>
      {batch && orderLines.length > 0 && <ul className="bookshop-order" aria-label="已选用品">
        {orderLines.map(({item,quantity}) => <li key={item.id}>
          <span>{item.name} ×{quantity}</span>
          <button type="button" aria-label={`减少一份${item.name}`} onClick={() => removeOne(item.id)}>−</button>
        </li>)}
      </ul>}
      {batch && order.message && <p className="bookshop-batch-feedback" role="status">{order.message}</p>}
    </section>
    <div className="open-shop-book" key={`${category}-${page}`}>
      <div className="book-left-page">
        <h4>{book.title}</h4>
        <div className="book-products" aria-label={`${book.short}商品九宫格`}>{Array.from({ length: BOOK_PAGE_SIZE }, (_, index) => {
          const item = visible[index];
          if (!item) return <div key={`blank-${index}`} className="book-product book-product-blank" aria-hidden="true"/>;
          const quantity = order.quantities[item.id] ?? 0;
          return <button type="button" key={item.id} className="book-product" data-item-id={item.id}
            aria-label={batch ? `选购${item.name}一份，${item.price}摩尔豆，已选${quantity}份` : `选择${item.name}，${item.price}摩尔豆`}
            aria-pressed={batch ? quantity > 0 : selected?.id === item.id} onClick={() => selectItem(item)}>
            <img src={item.image} alt="" draggable={false}/><b>{item.name}</b><span>{item.price} 豆</span>
            {batch && quantity > 0 && <small className="bookshop-item-quantity" aria-hidden="true">×{quantity}</small>}
          </button>;
        })}</div>
        <nav className="bookshop-pages" aria-label="商店翻页"><button type="button" aria-label="商店上一页" disabled={page === 0} onClick={() => turnPage(page - 1)}>‹</button><span>{page + 1} / {pages}</span><button type="button" aria-label="商店下一页" disabled={page + 1 >= pages} onClick={() => turnPage(page + 1)}>›</button></nav>
      </div>
      <div className="book-right-page">
        {selected && <article className="book-item-detail" data-selected-item={selected.id}>
          <div className="book-item-portrait"><img src={selected.image} alt={selected.name} draggable={false}/></div>
          <h4>{selected.name}</h4>
          <p className="book-item-effects">{itemEffectLine(selected)}</p>
          <p className="book-item-owned" role="status">背包 <b>{count}</b> 份</p>
          {locked && <p className="book-item-stage">{['种子期', '初级', '中级', '高级'][selected.minStage]}时使用，可以先收好。</p>}
          {batch
            ? <button type="button" className="book-buy" aria-label={`再选一份${selected.name}`} onClick={() => selectItem(selected)}><b>{selected.price} 摩尔豆</b><span>选一份</span></button>
            : <button type="button" className="book-buy" aria-label={`购买${selected.name}`} disabled={!enough || full} onClick={() => onBuy({[selected.id]:1})}><b>{selected.price} 摩尔豆</b><span>{full ? selected.reusable?'已拥有':'背包已满' : enough ? '买一份' : '摩尔豆不足'}</span></button>}
        </article>}
      </div>
    </div>
  </section>;
}
