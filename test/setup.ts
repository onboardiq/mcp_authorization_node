import { z } from 'zod';
import { extendZodWithMcpAuth } from '../src/extend-zod.js';

// Extend Zod before any test files are loaded,
// so module-level schema definitions can use .requires() etc.
extendZodWithMcpAuth(z);
