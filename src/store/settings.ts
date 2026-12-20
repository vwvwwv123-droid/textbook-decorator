// 기기 설정 (localStorage). 문서가 아니라 기기에 붙는 값만.

function newDeviceId(): string {
  return Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
}

export function deviceId(): string {
  let id = localStorage.getItem('deviceId');
  if (!id) { id = newDeviceId(); localStorage.setItem('deviceId', id); }
  return id;
}

export const owner = () => localStorage.getItem('owner') ?? '';
export const setOwner = (name: string) => localStorage.setItem('owner', name.trim());
