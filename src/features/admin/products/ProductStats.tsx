'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from 'antd';
import { FiBarChart2, FiChevronRight, FiRefreshCw, FiSearch } from 'react-icons/fi';
import { productStatsOptions } from '@/queries/storefront';
import { atMigration, inventoryRows, percentage } from './inventory';

const number = (n: number) => n.toLocaleString('zh-TW');
const delta = (n: number) => (n === 0 ? '持平' : (n > 0 ? '+' : '−') + number(Math.abs(n)));
type Rows = ReturnType<typeof inventoryRows>;

function Bar({ ratio }: { ratio: number }) {
  return (
    <svg aria-hidden="true" className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <rect height="100%" rx="4" width={ratio * 100 + '%'} className="fill-blue-600" />
    </svg>
  );
}

function Breakdown({ rows }: { rows: Rows }) {
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState('high');
  const filtered = rows.filter((row) =>
    row.label.toLowerCase().includes(search.trim().toLowerCase())
  );
  if (order === 'low') filtered.sort((a, b) => a.count - b.count);
  if (order === 'change') filtered.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  return (
    <>
      <p className="text-sm text-slate-600">
        與 2026/12/28 搬遷時的上架商品比較。每件商品在同一分類只計一次。
      </p>
      <div className="my-4 flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-300 px-3 focus-within:border-blue-600">
          <FiSearch className="shrink-0 text-slate-500" aria-hidden="true" />
          <input
            type="search"
            className="w-full min-w-0 py-2 outline-none"
            aria-label="搜尋分類"
            placeholder="搜尋分類"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          className="rounded-lg border border-slate-300 px-2 text-sm"
          aria-label="分類排序"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
        >
          <option value="high">件數由多到少</option>
          <option value="low">件數由少到多</option>
          <option value="change">變動最大</option>
        </select>
      </div>
      <div className="max-h-[55dvh] overflow-auto rounded-lg border border-slate-200">
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="sticky top-0 bg-slate-100 text-xs text-slate-600">
            <tr>
              {['分類', '目前', '占比', '搬遷時', '變化'].map((label) => (
                <th
                  key={label}
                  className="px-1 py-3 whitespace-nowrap first:pl-2 first:text-left last:pr-2 sm:px-4"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.value} className="border-t border-slate-100 hover:bg-blue-50">
                <th scope="row" className="w-2/5 py-2 pr-1 pl-2 text-left font-medium sm:px-4">
                  <div className="mb-1">{row.label}</div>
                  <Bar ratio={row.count / (rows[0]?.count || 1)} />
                </th>
                <td className="px-1 font-bold text-slate-900 sm:px-4">{number(row.count)}</td>
                <td className="px-1 text-slate-600 sm:px-4">{percentage(row.share)}</td>
                <td className="px-1 text-slate-600 sm:px-4">{number(row.before)}</td>
                <td
                  className={`pr-2 pl-1 text-xs whitespace-nowrap sm:px-4 ${row.change > 0 ? 'text-emerald-700' : row.change < 0 ? 'text-orange-700' : 'text-slate-500'}`}
                >
                  {delta(row.change)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <p className="py-8 text-center text-slate-500">找不到符合的分類</p>}
      </div>
      <p className="mt-3 text-xs text-slate-600">
        占比為該分類件數除以全部上架商品數。商品可跨類，合計可能超過 100%。
      </p>
    </>
  );
}

export default function ProductStats() {
  const { data, isFetching, isError, dataUpdatedAt, refetch } = useQuery(productStatsOptions);
  const [open, setOpen] = useState(false);
  const rows = data ? inventoryRows(data) : [];
  const updated = new Date(dataUpdatedAt).toLocaleTimeString('zh-TW', {
    timeZone: 'Asia/Taipei',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return (
    <section
      aria-labelledby="inventory-title"
      className="flex min-w-0 flex-col rounded-2xl bg-white p-5 text-slate-900 shadow-sm md:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="inventory-title" className="flex items-center gap-2 text-xl font-bold">
          <FiBarChart2 className="text-blue-700" aria-hidden="true" />
          商品概況
        </h2>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => void refetch()}
          aria-label="重新整理統計"
          className="flex items-center gap-2 rounded-lg p-2 text-xs text-slate-600 hover:bg-slate-100"
        >
          {isFetching ? '更新中' : dataUpdatedAt ? updated + ' 更新' : '重新整理'}
          <FiRefreshCw className={isFetching ? 'animate-spin' : ''} />
        </button>
      </div>
      {isError && (
        <p role="alert" className="my-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {data ? '更新失敗，目前顯示上次的統計。' : '無法取得統計，仍可上傳商品。'}{' '}
          <button className="underline" type="button" onClick={() => void refetch()}>
            重試
          </button>
        </p>
      )}
      {!data && !isError && (
        <div
          role="status"
          className="mt-5 animate-pulse rounded-xl bg-slate-100 p-6 text-center text-sm text-slate-600"
        >
          正在讀取商品數量…
        </div>
      )}
      {data && (
        <>
          <dl className="mt-4 grid grid-cols-[1.25fr_1fr_1fr] divide-x divide-blue-100 rounded-xl bg-blue-50 py-4 text-center tabular-nums">
            {(
              [
                ['上架商品', data.total],
                ['跨類商品', data.multiple],
                ['商品分類', rows.length]
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium text-slate-600">{label}</dt>
                <dd className="mt-1 text-2xl font-bold tracking-tight text-blue-950 sm:text-3xl">
                  {number(value)}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 text-xs text-slate-600">
            搬遷時共 {number(atMigration.total)} 件，目前
            {data.total === atMigration.total
              ? '持平'
              : `淨變化 ${delta(data.total - atMigration.total)} 件`}
            。
          </div>
          <div className="mt-6 mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">商品最多的 8 個分類</h3>
            <span className="text-xs text-slate-500">單位：件</span>
          </div>
          <ol className="flex flex-1 flex-col justify-between gap-3 tabular-nums">
            {rows.slice(0, 8).map((row) => (
              <li
                key={row.value}
                className="grid grid-cols-[6rem_1fr_3rem] items-center gap-2 text-sm"
              >
                <span>{row.label}</span>
                <Bar ratio={row.count / (rows[0]?.count || 1)} />
                <span className="text-right font-semibold">{number(row.count)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-xs leading-relaxed text-slate-600">
            同一商品可出現在多個分類，上架總數只計一次。
          </p>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-4 flex w-full items-center justify-center gap-1 rounded-lg border border-blue-200 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-50"
          >
            查看全部 {rows.length} 個分類
            <FiChevronRight aria-hidden="true" />
          </button>
          <Modal
            title="各分類商品統計"
            open={open}
            onCancel={() => setOpen(false)}
            footer={null}
            width={720}
            centered
            destroyOnHidden
          >
            <Breakdown rows={rows} />
          </Modal>
        </>
      )}
    </section>
  );
}
