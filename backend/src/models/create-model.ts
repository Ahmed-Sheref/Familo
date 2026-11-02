import mongoose, { Schema } from 'mongoose';
export function createModel(
    name: string,
    fields: Record<string, any>,
    indexes: Array<[Record<string, any>, Record<string, any>?]> = [],
)
{
    const schema = new Schema<any>(fields, { timestamps: true, strict: 'throw', versionKey: '__v' });
    for (const [keys, options] of indexes)
    {
        schema.index(keys, options);
    }
    return mongoose.model<any>(name, schema);
}
