import { getToken } from '../storage';
import type { RequestInstanceState } from './type';
import { Toast } from '@douyinfe/semi-ui';

export function getAuthorization() {
  const token = getToken();
  const Authorization = token ? `${token}` : null;

  return Authorization;
}

export function showErrorMsg(state: RequestInstanceState, message: string) {
  if (!state.errMsgStack?.length) {
    state.errMsgStack = [];
  }

  const isExist = state.errMsgStack.includes(message);

  if (!isExist) {
    state.errMsgStack.push(message);

    Toast?.error({
      content: message,
      onClose: () => {
        state.errMsgStack = state.errMsgStack.filter(msg => msg !== message);

        setTimeout(() => {
          state.errMsgStack = [];
        }, 5000);
      }
    });
  }
}
