import type { Application } from 'express';
import swaggerJsDoc from 'swagger-jsdoc';
import swaggerUI from 'swagger-ui-express';
import { createSwaggerOptions } from './swagger.config';

export function setupSwagger(app: Application): void {
  const swaggerDocs = swaggerJsDoc(createSwaggerOptions());
  app.use('/docs', swaggerUI.serve, swaggerUI.setup(swaggerDocs));
}
