import { Router } from 'express';
import { sendSuccess } from '../../common/errors.ts';
import { parseDto } from '../../common/validation.ts';
import {
  loginDto,
  refreshDto,
  registerDto,
  requestRecoveryDto,
  resetPasswordDto,
  verifyOtpDto,
} from './auth.dto.ts';
import {
  loginUser,
  logoutSession,
  registerUser,
  requestAccountRecovery,
  resetAccountPassword,
  rotateRefreshToken,
  verifyOtp,
} from './auth.service.ts';

export const authRouter = Router();

authRouter.post('/register', async (req, res, next) => {
  try {
    const dto = parseDto(registerDto, req.body);
    const result = await registerUser(dto, req.ip);
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', (req, res, next) => {
  try {
    const dto = parseDto(loginDto, req.body);
    const result = loginUser(dto, req.ip);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-otp', (req, res, next) => {
  try {
    const dto = parseDto(verifyOtpDto, req.body);
    const result = verifyOtp(dto, req.ip);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', (req, res, next) => {
  try {
    const dto = parseDto(refreshDto, req.body);
    const result = rotateRefreshToken(dto.refreshToken, req.ip);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (req, res, next) => {
  try {
    const dto = parseDto(refreshDto, req.body);
    const result = logoutSession(dto.refreshToken, req.ip);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/recover/request', async (req, res, next) => {
  try {
    const dto = parseDto(requestRecoveryDto, req.body);
    const result = await requestAccountRecovery(dto);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/recover/reset', (req, res, next) => {
  try {
    const dto = parseDto(resetPasswordDto, req.body);
    const result = resetAccountPassword(dto, req.ip);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});
