import React from 'react';
import { Check } from 'lucide-react';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import {
  BoltIcon,
  GemIcon,
  MaskIcon,
  RadarIcon,
  ShieldIcon,
  ShoppingBagIcon,
} from '../components/icons/GameIcons';
import { useGame } from '../context/GameContext';
import { SHOP_ITEMS } from '../data/gameConfig';
import { ShopItem } from '../types/game';

function renderUpgradeIcon(icon: ShopItem['icon']) {
  switch (icon) {
    case 'mask':
      return <MaskIcon size={28} />;
    case 'radar':
      return <RadarIcon size={28} />;
    case 'bolt':
      return <BoltIcon size={28} />;
    case 'shield':
      return <ShieldIcon size={28} />;
  }
}

export const ShopScreen: React.FC = () => {
  const { state, buyUpgrade, showToast } = useGame();

  const handleBuy = (item: ShopItem) => {
    const res = buyUpgrade(item.id);
    showToast(res.message, res.ok ? 'green' : 'orange');
  };

  return (
    <div className="flex-1 flex flex-col pb-24">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b-2 border-[#f0f0f0] px-4 py-3.5 safe-top">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBagIcon size={26} />
            <div>
              <h1 className="text-xl font-black text-[#4b4b4b] leading-none">
                Upgrade Shop
              </h1>
              <p className="text-xs font-bold text-[#afafaf] mt-1">
                Power up for Pune matches
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-[#ddf4ff] border-2 border-[#9ee0ff] rounded-2xl px-3 py-1.5">
            <GemIcon size={18} />
            <span className="text-sm font-black text-[#1899d6]">
              {state.gems}
            </span>
          </div>
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4">
        {/* Peeko Shop Assistant */}
        <section className="bg-gradient-to-r from-[#fff3d6] via-white to-[#ddf4ff] border-2 border-[#ffd8a8] rounded-[22px] p-4 flex items-center gap-3">
          <Peeko expression="happy" size={76} className="shrink-0" />
          <div>
            <div className="text-xs font-black text-[#d97a00] uppercase tracking-wider">
              Peeko&apos;s Gear Stand
            </div>
            <p className="text-sm font-extrabold text-[#4b4b4b] mt-0.5 leading-snug">
              Earn +10 gems on wins and +2 on tough rounds. Upgrades apply
              automatically in every match!
            </p>
          </div>
        </section>

        {/* Upgrade Items */}
        <div className="space-y-3">
          {SHOP_ITEMS.map((item) => {
            const owned = state.ownedUpgrades.includes(item.id);
            const canAfford = state.gems >= item.cost;

            return (
              <div
                key={item.id}
                className={[
                  'bg-white border-2 rounded-[22px] p-4 transition-all',
                  owned ? 'border-[#b8ef82] bg-[#f8fff0]' : 'border-[#e5e5e5]',
                ].join(' ')}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className="w-13 h-13 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${item.accentColor}20` }}
                  >
                    {renderUpgradeIcon(item.icon)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-black text-[#4b4b4b]">
                        {item.name}
                      </h2>
                      {owned && (
                        <span className="inline-flex items-center gap-1 bg-[#e9fad8] text-[#58a700] text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full">
                          <Check size={12} strokeWidth={3} />
                          Owned
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-bold text-[#666666] mt-0.5">
                      {item.description}
                    </p>
                    <p className="text-xs font-extrabold text-[#1899d6] mt-1">
                      {item.detail}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-3">
                  {!owned && !canAfford ? (
                    <span className="text-xs font-extrabold text-[#ff4b4b]">
                      Need {item.cost - state.gems} more gems
                    </span>
                  ) : (
                    <span className="text-xs font-extrabold text-[#afafaf] uppercase tracking-wider">
                      {owned ? 'Active in matches' : 'Permanent upgrade'}
                    </span>
                  )}

                  <ChunkyButton
                    variant={owned ? 'white' : canAfford ? 'blue' : 'white'}
                    size="sm"
                    disabled={owned}
                    onClick={() => handleBuy(item)}
                    className="shrink-0"
                  >
                    {owned ? (
                      'Owned'
                    ) : (
                      <>
                        <GemIcon size={15} color={canAfford ? '#ffffff' : '#1cb0f6'} />
                        <span>{item.cost} Gems</span>
                      </>
                    )}
                  </ChunkyButton>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};
