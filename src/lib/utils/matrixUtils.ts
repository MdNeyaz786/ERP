export interface MatrixShadeRow {
  shade_code: string;
  group_name: string;
  stock: Record<string, number>;
  row_total: number;
}

export interface MatrixGroup {
  group_name: string;
  shades: MatrixShadeRow[];
  group_total: number;
  group_type_totals: Record<string, number>;
  columns: string[];
}

export function computeMatrixData(stock: any[]): MatrixGroup[] {
  const groupsMap: Record<string, MatrixGroup> = {};

  for (const s of (stock || [])) {
    if (s.is_active === false) continue;
    if ((s.total_pcs || 0) <= 0) continue;

    const originalGroupName = s.group_name || 'Unknown';
    const groupKey = originalGroupName.toUpperCase();
    const shadeCode = s.shade_code;
    const rawCategory = s.item_category || 'Unknown';
    const accessory = s.accessory_name;
    const pcs = s.total_pcs || 0;

    let columnName = rawCategory;
    if (rawCategory.toLowerCase() === 'accessory') {
      columnName = accessory || 'Accessory';
    } else if (rawCategory.toLowerCase() === 'l-patti') {
      columnName = 'L-Profile';
    }

    if (!groupsMap[groupKey]) {
      groupsMap[groupKey] = {
        group_name: originalGroupName,
        shades: [],
        group_total: 0,
        group_type_totals: {},
        columns: []
      };
    }

    const group = groupsMap[groupKey];
    
    if (!group.columns.includes(columnName)) {
      group.columns.push(columnName);
    }

    let shadeRow = group.shades.find(sh => sh.shade_code === shadeCode);
    if (!shadeRow) {
      shadeRow = {
        shade_code: shadeCode,
        group_name: originalGroupName,
        stock: {},
        row_total: 0
      };
      group.shades.push(shadeRow);
    }

    shadeRow.stock[columnName] = (shadeRow.stock[columnName] || 0) + pcs;
    shadeRow.row_total += pcs;

    group.group_total += pcs;
    group.group_type_totals[columnName] = (group.group_type_totals[columnName] || 0) + pcs;
  }
  
  for (const key in groupsMap) {
    groupsMap[key].columns.sort((a, b) => {
      const getOrder = (col: string) => {
        const lower = col.toLowerCase();
        if (lower === 'panel') return 1;
        if (lower === 'l-profile') return 2;
        if (lower === 'u-profile' || lower === 'u-patti') return 3;
        return 4;
      };
      
      const orderA = getOrder(a);
      const orderB = getOrder(b);
      
      if (orderA !== orderB) {
        return orderA - orderB;
      }
      return a.localeCompare(b);
    });
  }

  const sortedGroups = Object.values(groupsMap).sort((a, b) => a.group_name.localeCompare(b.group_name));

  for (const group of sortedGroups) {
    group.shades.sort((a, b) => a.shade_code.localeCompare(b.shade_code));
  }

  return sortedGroups;
}
