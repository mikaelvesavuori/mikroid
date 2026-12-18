import { getRandomValues } from 'node:crypto';

import type {
  IdConfiguration,
  IdConfigurationOptions,
  IdStyle,
  MikroIDOptions
} from './interfaces';

const STYLES: readonly IdStyle[] = ['alphanumeric', 'extended', 'hex'];

/**
 * @description MikroID generates unique, customizable identifiers
 * for your applications with cryptographically secure randomness.
 * It's tiny (< 1KB minified and gzipped), has zero dependencies,
 * and supports a more random (and more economical format)
 * than UUID v4 and NanoID.
 */
export class MikroID {
  private options: Record<string, IdConfiguration>;
  private readonly defaultLength = 16;
  private readonly defaultOnlyLowerCase = false;
  private readonly defaultStyle: IdStyle = 'extended';
  private readonly defaultUrlSafe = true;

  constructor(options?: MikroIDOptions) {
    this.options = {};

    if (options) {
      for (const [name, config] of Object.entries(options)) {
        // Fall back to the options key as the configuration name if not provided
        this.options[name] = this.generateConfig({ name, ...config });
      }
    }
  }

  /**
   * @description Adds a new ID configuration to the options collection.
   * This allows for reusable ID configurations with custom settings.
   */
  public add(config: IdConfigurationOptions) {
    if (!config?.name) throw new Error('Missing name for the ID configuration');

    this.options[config.name] = this.generateConfig(config);
  }

  /**
   * @description Removes an existing ID configuration from the options collection.
   * Use this to clean up configurations that are no longer needed.
   */
  public remove(config: Partial<IdConfiguration> & { name: string }) {
    if (!config?.name) throw new Error('Missing name for the ID configuration');
    delete this.options[config.name];
  }

  /**
   * @description Creates a new ID.
   *
   * You may set an explicit `length` for the ID, or use the defaults provided.
   *
   * Optionally, `style` may be passed to specify the ID style (default is 'extended').
   * - 'extended': includes safe special characters for more unique combinations
   * - 'alphanumeric': uses only letters and numbers
   * - 'hex': uses only 0-9 and a-f (A-F)
   *
   * Optionally, `onlyLowerCase` may be passed which for alphanumeric
   * IDs will return a string that only uses numbers and lower-case letters.
   *
   * Optionally, `urlSafe` may be passed which determines whether to use
   * URL-safe characters only.
   *
   * @example
   * const mikroid = new MikroID();
   * const id = mikroid.create(16, 'alphanumeric'); // 16-character alphanumeric ID
   * const shortId = mikroid.create(8); // 8-character extended ID
   * const longId = mikroid.create(12); // 12-character extended ID
   */
  public create(
    length?: number,
    style?: IdStyle,
    onlyLowerCase?: boolean,
    urlSafe?: boolean
  ): string {
    const config = this.generateConfig({
      length,
      style,
      onlyLowerCase,
      urlSafe
    });

    return this.generateId(config);
  }

  /**
   * @description Creates a new ID using your custom ID configuration.
   *
   * @example
   * const id = new MikroID().custom('my-custom-id'); // ID created using 'my-custom-id' configuration
   */
  public custom(name: string): string {
    const config = this.options[name];
    if (config) return this.generateId(config);
    throw new Error(`No configuration found with name: ${name}`);
  }

  /**
   * @description Generate a cleaned, ready-to-use configuration.
   */
  private generateConfig(options?: IdConfigurationOptions): IdConfiguration {
    const config: IdConfiguration = {
      name: options?.name ?? '',
      length: options?.length ?? this.defaultLength,
      onlyLowerCase: options?.onlyLowerCase ?? this.defaultOnlyLowerCase,
      style: options?.style ?? this.defaultStyle,
      urlSafe: options?.urlSafe ?? this.defaultUrlSafe
    };

    if (!Number.isInteger(config.length) || config.length < 1) {
      throw new Error(
        `ID length must be a positive integer, but got: ${options?.length}`
      );
    }

    this.assertValidStyle(config.style);

    return config;
  }

  /**
   * @description Validates that the given style is a known ID style.
   */
  private assertValidStyle(style: IdStyle) {
    if (!STYLES.includes(style)) {
      throw new Error(
        `Unknown ID style "${style}". Must be one of "extended" (default), "alphanumeric", or "hex".`
      );
    }
  }

  /**
   * @description Gets the appropriate character set based on style and options
   */
  private getCharacterSet(
    style: IdStyle,
    onlyLowerCase: boolean,
    urlSafe: boolean
  ): string {
    if (style === 'hex')
      return onlyLowerCase ? '0123456789abcdef' : '0123456789abcdefABCDEF';

    if (style === 'alphanumeric')
      return onlyLowerCase
        ? 'abcdefghijklmnopqrstuvwxyz0123456789'
        : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

    // Styles are validated in generateConfig, so 'extended' is the only remaining option
    const base = onlyLowerCase
      ? 'abcdefghijklmnopqrstuvwxyz0123456789'
      : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    return urlSafe ? `${base}-._~` : `${base}-._~!$()*+,;=:`;
  }

  /**
   * @description Generates an ID using the specified configuration.
   * Uses cryptographically secure random generation with rejection sampling
   * to guarantee a uniform distribution over the character set.
   */
  private generateId(config: IdConfiguration): string {
    const { length, onlyLowerCase, style, urlSafe } = config;

    const characters = this.getCharacterSet(style, onlyLowerCase, urlSafe);

    // Smallest power of two >= characters.length, minus one, to make a bitmask
    const mask = (1 << Math.ceil(Math.log2(characters.length))) - 1;
    const step = Math.ceil((1.6 * mask * length) / characters.length);

    let id = '';

    while (id.length < length) {
      const bytes = new Uint8Array(step);
      getRandomValues(bytes);

      for (let i = 0; i < step; i++) {
        const byte = bytes[i] & mask;
        if (byte < characters.length) {
          id += characters[byte];
          if (id.length === length) break;
        }
      }
    }

    return id;
  }
}
