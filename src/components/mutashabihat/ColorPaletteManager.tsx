import React, { useState } from 'react';
import { ColorPaletteItem, DEFAULT_COLOR_PALETTE } from '../../types/mutashabihat';
import { Plus, Edit2, Trash2, Check, X, Palette, Sparkles } from 'lucide-react';

interface ColorPaletteManagerProps {
  palette: ColorPaletteItem[];
  selectedColorId: string | null;
  onSelectColor: (colorId: string) => void;
  onAddColor: (color: { name: string; color: string }) => void;
  onUpdateColor: (colorId: string, patch: { name?: string; color?: string }) => void;
  onDeleteColor: (colorId: string) => void;
  compact?: boolean;
}

export const ColorPaletteManager: React.FC<ColorPaletteManagerProps> = ({
  palette,
  selectedColorId,
  onSelectColor,
  onAddColor,
  onUpdateColor,
  onDeleteColor,
  compact = false
}) => {
  const [isAddingOpen, setIsAddingOpen] = useState(false);
  const [editingColorId, setEditingColorId] = useState<string | null>(null);

  // New color form state
  const [newName, setNewName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#D97706');

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editColorHex, setEditColorHex] = useState('');

  const quickColorSuggestions = [
    'المشترك',
    'الاختلاف',
    'التقديم',
    'التأخير',
    'الزيادة',
    'الحذف',
    'الاستبدال',
    'خاتمة متطابقة',
    'خاتمة بنيوية'
  ];

  const handleStartAdd = () => {
    setNewName('');
    setNewColorHex('#059669');
    setIsAddingOpen(true);
  };

  const handleSaveNew = () => {
    if (!newName.trim()) return;
    onAddColor({
      name: newName.trim(),
      color: newColorHex
    });
    setIsAddingOpen(false);
    setNewName('');
  };

  const handleStartEdit = (color: ColorPaletteItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingColorId(color.id);
    setEditName(color.name);
    setEditColorHex(color.color);
  };

  const handleSaveEdit = (colorId: string) => {
    if (!editName.trim()) return;
    onUpdateColor(colorId, {
      name: editName.trim(),
      color: editColorHex
    });
    setEditingColorId(null);
  };

  const handleDelete = (colorId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (palette.length <= 1) {
      alert('يجب الإبقاء على لون واحد على الأقل في لوحة الألوان');
      return;
    }
    if (window.confirm('هل تريد حذف هذا اللون؟ ستتحول أي مقاطع ملونة به تلقائياً إلى لون بديل دون فقدان بيانات الآيات.')) {
      onDeleteColor(colorId);
    }
  };

  return (
    <div className={`w-full font-sans-arabic ${compact ? 'space-y-1.5' : 'space-y-3'}`}>
      {/* Header bar */}
      <div className={`flex items-center justify-between gap-2 ${compact ? 'py-0.5' : ''}`}>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Palette className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#1A5C5C] dark:text-[#C5A16A]`} />
          <span className={`${compact ? 'text-xs' : 'text-xs sm:text-sm'} font-bold text-[#0F1419] dark:text-[#F4F0E7]`}>
            لوحة الألوان ({palette.length})
          </span>
        </div>

        <button
          type="button"
          onClick={handleStartAdd}
          className={`inline-flex items-center gap-1 font-bold rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#2B7470]/20 dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20 transition-colors cursor-pointer ${
            compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
          }`}
        >
          <Plus className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span>إضافة لون جديد</span>
        </button>
      </div>

      {/* Add New Color Modal/Form */}
      {isAddingOpen && (
        <div className={`rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-xs animate-in fade-in duration-150 ${
          compact ? 'p-2 space-y-1.5' : 'p-3 space-y-2.5 rounded-[8px]'
        }`}>
          <div className="flex items-center justify-between pb-1 border-b border-[#DED8C9] dark:border-[#33433F]">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">إضافة لون وتحديد دلالته</span>
            <button
              type="button"
              onClick={() => setIsAddingOpen(false)}
              className="text-[#7B8885] hover:text-[#0F1419] dark:text-[#8B9B96] dark:hover:text-[#F4F0E7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] sm:text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-0.5">
                اسم اللون / دلالة التشابه:
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثال: التقديم والتأخير"
                className="w-full px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:ring-1 focus:ring-[#1A5C5C] dark:focus:ring-[#C5A16A] text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] sm:text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-0.5">
                درجة اللون:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  className="w-7 h-7 rounded-[4px] cursor-pointer border-0 p-0"
                />
                <input
                  type="text"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  className="w-20 px-1.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] font-mono text-[#0F1419] dark:text-[#F4F0E7] uppercase text-center text-xs"
                />
              </div>
            </div>
          </div>

          {/* Quick suggestions */}
          <div>
            <span className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] block mb-1">اقتراحات سريعة للاسم:</span>
            <div className="flex flex-wrap gap-1">
              {quickColorSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setNewName(s)}
                  className="px-1.5 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[10px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9] dark:hover:bg-[#33433F] cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-1.5 pt-1 border-t border-[#DED8C9] dark:border-[#33433F]">
            <button
              type="button"
              onClick={() => setIsAddingOpen(false)}
              className="px-2.5 py-0.5 rounded-[4px] text-xs text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#172322]"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={!newName.trim()}
              onClick={handleSaveNew}
              className="px-3.5 py-0.5 rounded-[4px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134646] dark:bg-[#2B7470] disabled:opacity-50"
            >
              إضافة
            </button>
          </div>
        </div>
      )}

      {/* Colors List / Swatches */}
      <div className={compact ? 'flex flex-wrap items-center gap-1.5' : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2'}>
        {palette.map((colorItem) => {
          const isSelected = selectedColorId === colorItem.id;
          const isEditing = editingColorId === colorItem.id;

          if (isEditing) {
            return (
              <div
                key={colorItem.id}
                className={`${compact ? 'p-1.5' : 'col-span-2 p-2'} rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border-2 border-[#1A5C5C] dark:border-[#C5A16A] flex items-center gap-1.5 text-xs`}
              >
                <input
                  type="color"
                  value={editColorHex}
                  onChange={(e) => setEditColorHex(e.target.value)}
                  className="w-5 h-5 rounded cursor-pointer p-0 border-0"
                />
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-24 px-1.5 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] text-xs"
                />
                <button
                  type="button"
                  onClick={() => setEditingColorId(null)}
                  className="p-0.5 text-[#7B8885] hover:text-[#0F1419] dark:text-[#8B9B96] dark:hover:text-[#F4F0E7]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveEdit(colorItem.id)}
                  className="p-0.5 text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 font-bold"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          }

          return (
            <div
              key={colorItem.id}
              onClick={() => onSelectColor(colorItem.id)}
              className={`group relative rounded-[6px] border transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                compact ? 'px-2.5 py-1 text-xs' : 'p-2.5 text-xs'
              } ${
                isSelected
                  ? 'border-[#1A5C5C] dark:border-[#C5A16A] ring-1.5 ring-[#1A5C5C]/40 bg-[#F7F4EA] dark:bg-[#121C1B] shadow-2xs font-bold'
                  : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#B8935F]/60'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} rounded-full shrink-0 border border-black/10 dark:border-white/10 shadow-2xs`}
                  style={{ backgroundColor: colorItem.color }}
                />
                <span className={`text-xs text-[#0F1419] dark:text-[#F4F0E7] truncate ${isSelected ? 'font-bold' : 'font-medium'}`}>
                  {colorItem.name}
                </span>
              </div>

              {/* Action buttons (Edit & Delete) */}
              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={(e) => handleStartEdit(colorItem, e)}
                  className="p-0.5 text-[#7B8885] hover:text-[#0F1419] dark:text-[#8B9B96] dark:hover:text-[#F4F0E7] rounded"
                  title="تعديل اسم أو درجة اللون"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
                {palette.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => handleDelete(colorItem.id, e)}
                    className="p-0.5 text-[#7B8885] hover:text-rose-500 rounded"
                    title="حذف هذا اللون"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
