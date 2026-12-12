import { AppError } from '../../shared';

export class LlmError extends AppError {
  constructor(message: string, code = 'LLM_ERROR') {
    super(code, message);
  }
}
