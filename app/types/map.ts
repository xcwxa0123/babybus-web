export interface BusStop {
    id: string;
    name: string;
    location: string; // "lng,lat"
}

export interface BusLine {
    id: string;
    name: string;
    type?: string;
    uicolor?: string;
    polyline: string;
    citycode?: string;
    start_stop?: string;
    end_stop?: string;
    direc?: string; // 反向线路 id
    start_time?: string;
    end_time?: string;
    distance?: string;
    basic_price?: number;
    total_price?: number;
    timedesc?: string; // URL 编码的 JSON 串
    busstops?: BusStop[];
    color?: string; // 渐变起点色（也用于站点描边等单色场合）
    color2?: string; // 渐变终点色
}

export interface LineCandidate {
    id: string;
    name: string;
    color: string;
    color2?: string;
}

export type AreaLevel = 'country' | 'province' | 'city' | 'district' | 'street' | string;

export interface AreaScope {
    adcode: string;
    name: string;
    level: AreaLevel;
}

export interface LineLoadProgress {
    loaded: number;
    total: number;
    drawn: number;
}

export type SideTabKey = 'lines' | 'stops' | 'around';

export function gradientOf(c1?: string, c2?: string): string {
    if (!c1) return '';
    return `linear-gradient(135deg, ${c1}, ${c2 || c1})`;
}
