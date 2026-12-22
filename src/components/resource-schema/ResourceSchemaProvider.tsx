import type { FC, ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';
import type { K8sKind } from '@openshift-console/dynamic-plugin-sdk';
import {
  definitionForProperty,
  fetchSwagger,
  getSwaggerDefinitions,
} from '../pipeline-builder/swagger';
import type {
  SwaggerDefinition,
  SwaggerDefinitions,
} from '../pipeline-builder/swagger';

const ResourceSchemaContext = createContext<SwaggerDefinitions>(undefined);

/**
 * Fetches the cluster's OpenAPI definitions once, when the plugin loads, and
 * keeps them for the rest of the console session. The document covers every
 * resource the cluster serves, custom resources included, so a page can read
 * the schema of any CR without issuing a request of its own.
 *
 * Registered as a `console.context-provider` extension.
 */
export const ResourceSchemaProvider: FC<{ children?: ReactNode }> = ({
  children,
}) => {
  const [definitions, setDefinitions] = useState<SwaggerDefinitions>(
    getSwaggerDefinitions,
  );

  useEffect(() => {
    if (getSwaggerDefinitions()) return;
    fetchSwagger().then(setDefinitions);
  }, []);

  return (
    <ResourceSchemaContext.Provider value={definitions}>
      {children}
    </ResourceSchemaContext.Provider>
  );
};

/** Required by the `console.context-provider` extension point. */
export const useResourceSchemaContext = () => useContext(ResourceSchemaContext);

/**
 * The schema of a single property of a custom resource, e.g.
 * `spec.queueingStrategy`, which carries the CRD's own description and, for
 * string enums, the values the installed CRD accepts. Returns `undefined`
 * until the definitions have loaded.
 */
export const useResourceSchemaProperty = (
  model: K8sKind,
  propertyPath: string,
): SwaggerDefinition | undefined => {
  const definitions = useContext(ResourceSchemaContext);
  return definitions ? definitionForProperty(model, propertyPath) : undefined;
};
