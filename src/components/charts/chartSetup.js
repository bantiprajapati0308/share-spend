// Chart.js registration and common setup
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarController,
    LineController,
    BarElement,
    LineElement,
    PointElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler,
} from 'chart.js';

// Register Chart.js components
ChartJS.register(
    CategoryScale,
    LinearScale,
    BarController,
    LineController,
    BarElement,
    LineElement,
    PointElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

export { ChartJS };