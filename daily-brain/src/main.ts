import './styles.css';
import { App } from './app';

const root = document.getElementById('app')!;
const app = new App(root);
void app.init();

// 개발 중 콘솔에서 상태 확인용
if (import.meta.env.DEV) (window as unknown as { app: App }).app = app;
