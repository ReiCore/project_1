// Gói hậu kỳ cho Sài Gòn Chuẩn Vị: pmndrs postprocessing (quầng sáng mipmap, khử răng cưa SMAA) + N8AO (bóng tiếp xúc)
import { EffectComposer, RenderPass, EffectPass, ShaderPass, BloomEffect, SMAAEffect, SMAAPreset, EdgeDetectionMode, KernelSize } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
window.PPFX = { EffectComposer, RenderPass, EffectPass, ShaderPass, BloomEffect, SMAAEffect, SMAAPreset, EdgeDetectionMode, KernelSize, N8AOPostPass };
