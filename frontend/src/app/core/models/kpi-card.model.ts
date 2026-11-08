import { IconName } from '../../shared/ui/icon/icon.component';

export interface KpiCard {
    icon: IconName;
    title: string;
    value: string;
    trend: string;
    isPositive: boolean;
    highlighted: boolean;
    sparkline: string;
}